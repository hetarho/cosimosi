/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ mood: NonNullable<unknown> }} Inner_Sky_Next_MoodInputs */

const en_inner_sky_next_mood = /** @type {(inputs: Inner_Sky_Next_MoodInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`Fly to the next ${i?.mood} star`)
};

const ko_inner_sky_next_mood = /** @type {(inputs: Inner_Sky_Next_MoodInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`${i?.mood}의 다음 별로 이동`)
};

/**
* | output |
* | --- |
* | "Fly to the next {mood} star" |
*
* @param {Inner_Sky_Next_MoodInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_next_mood = /** @type {((inputs: Inner_Sky_Next_MoodInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_Next_MoodInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_next_mood(inputs)
	return ko_inner_sky_next_mood(inputs)
});