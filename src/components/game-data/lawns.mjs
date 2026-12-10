import modules from './raw/Objects/LevelModules.json' with { type: 'json' };
import properties from './raw/Objects/LawnProps.json' with { type: 'json' };

export const lawnTypes = modules.objects.filter(object => object.objclass === 'LawnType');
export const lawnProperties = properties.objects;
