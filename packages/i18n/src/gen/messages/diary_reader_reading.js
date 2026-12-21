/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Diary_Reader_ReadingInputs */

const en_diary_reader_reading = /** @type {(inputs: Diary_Reader_ReadingInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Unfolding the diary…`)
};

const ko_diary_reader_reading = /** @type {(inputs: Diary_Reader_ReadingInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`일기를 펼치는 중…`)
};

/**
* | output |
* | --- |
* | "Unfolding the diary…" |
*
* @param {Diary_Reader_ReadingInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const diary_reader_reading = /** @type {((inputs?: Diary_Reader_ReadingInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Diary_Reader_ReadingInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_diary_reader_reading(inputs)
	return ko_diary_reader_reading(inputs)
});