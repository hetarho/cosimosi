/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Diary_Reader_Read_ErrorInputs */

const en_diary_reader_read_error = /** @type {(inputs: Diary_Reader_Read_ErrorInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Couldn't open the diary.`)
};

const ko_diary_reader_read_error = /** @type {(inputs: Diary_Reader_Read_ErrorInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`일기를 펼치지 못했어요.`)
};

/**
* | output |
* | --- |
* | "Couldn't open the diary." |
*
* @param {Diary_Reader_Read_ErrorInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const diary_reader_read_error = /** @type {((inputs?: Diary_Reader_Read_ErrorInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Diary_Reader_Read_ErrorInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_diary_reader_read_error(inputs)
	return ko_diary_reader_read_error(inputs)
});