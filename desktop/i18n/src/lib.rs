//! Shared translations for the PvZ2 Gardendless desktop shell.
//!
//! The single source of truth is `../src/i18n.json`, which is also loaded by
//! the webview frontend. Keep the keys in sync with the `data-i18n`
//! attributes in `src/index.html` and `src/settings.html`.

use std::collections::HashMap;
use std::sync::OnceLock;

/// Languages supported by the desktop shell.
///
/// `En` is the default and the fallback for unknown/unsupported codes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Lang {
    En,
    Pt,
    Es,
    Zh,
    Hi,
    Ar,
}

impl Lang {
    /// Languages shown in the settings picker, in display order.
    pub const ALL: [Lang; 6] = [
        Lang::En,
        Lang::Pt,
        Lang::Es,
        Lang::Zh,
        Lang::Hi,
        Lang::Ar,
    ];

    /// Matches BCP 47-ish codes case-insensitively, tolerating region
    /// subtags (`pt-BR`, `zh- Hans-CN`, `zh-Hant`, …).
    pub fn from_code(value: &str) -> Self {
        let normalized = value.trim().to_ascii_lowercase().replace('_', "-");
        let primary = normalized.split('-').next().unwrap_or("en");
        match primary {
            "pt" => Self::Pt,
            "es" => Self::Es,
            "zh" => Self::Zh,
            "hi" => Self::Hi,
            "ar" => Self::Ar,
            _ => Self::En,
        }
    }

    pub fn code(self) -> &'static str {
        match self {
            Self::En => "en",
            Self::Pt => "pt",
            Self::Es => "es",
            Self::Zh => "zh",
            Self::Hi => "hi",
            Self::Ar => "ar",
        }
    }

    /// Matches the `lang` attribute value used in the webview.
    pub fn html_lang(self) -> &'static str {
        match self {
            Self::En => "en",
            Self::Pt => "pt-BR",
            Self::Es => "es",
            Self::Zh => "zh-CN",
            Self::Hi => "hi",
            Self::Ar => "ar",
        }
    }
}

fn table() -> &'static HashMap<String, HashMap<String, String>> {
    static TABLE: OnceLock<HashMap<String, HashMap<String, String>>> = OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(include_str!("../../src/i18n.json"))
            .expect("i18n.json must be valid JSON with a <lang> -> <key> -> <message> shape")
    })
}

/// Translate `key` into `lang`, falling back to English and finally to the key
/// itself so a missing string never panics.
pub fn translate(lang: Lang, key: &str) -> String {
    let table = table();
    table
        .get(lang.code())
        .and_then(|messages| messages.get(key))
        .or_else(|| table.get("en").and_then(|messages| messages.get(key)))
        .cloned()
        .unwrap_or_else(|| key.to_string())
}

/// Convenience shorthand for [`translate`].
pub fn t(lang: Lang, key: &str) -> String {
    translate(lang, key)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn falls_back_to_english_and_then_to_the_key() {
        assert_eq!(translate(Lang::En, "menu_quit"), "Quit");
        assert_eq!(translate(Lang::Pt, "menu_quit"), "Sair");
        assert_ne!(translate(Lang::Zh, "menu_quit"), "menu_quit");
        assert_eq!(translate(Lang::Ar, "__missing__"), "__missing__");
    }

    #[test]
    fn every_language_has_the_same_keys_as_english() {
        let table = table();
        let english = table.get("en").expect("english table");
        for lang in Lang::ALL {
            let other = table
                .get(lang.code())
                .unwrap_or_else(|| panic!("missing table for {}", lang.code()));
            for key in english.keys() {
                assert!(
                    other.contains_key(key),
                    "{} is missing key {key}",
                    lang.code()
                );
            }
        }
    }

    #[test]
    fn language_codes_round_trip() {
        for lang in Lang::ALL {
            assert_eq!(Lang::from_code(lang.code()), lang);
        }
        assert_eq!(Lang::from_code("pt-BR"), Lang::Pt);
        assert_eq!(Lang::from_code("zh-Hans-CN"), Lang::Zh);
        assert_eq!(Lang::from_code("es-419"), Lang::Es);
        assert_eq!(Lang::from_code("xx"), Lang::En);
    }
}
