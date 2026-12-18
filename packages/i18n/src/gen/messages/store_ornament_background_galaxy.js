/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Store_Ornament_Background_GalaxyInputs */

const en_store_ornament_background_galaxy = /** @type {(inputs: Store_Ornament_Background_GalaxyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Galaxy`)
};

const ko_store_ornament_background_galaxy = /** @type {(inputs: Store_Ornament_Background_GalaxyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`은하`)
};

/**
* | output |
* | --- |
* | "Galaxy" |
*
* @param {Store_Ornament_Background_GalaxyInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const store_ornament_background_galaxy = /** @type {((inputs?: Store_Ornament_Background_GalaxyInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Store_Ornament_Background_GalaxyInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_store_ornament_background_galaxy(inputs)
	return ko_store_ornament_background_galaxy(inputs)
});