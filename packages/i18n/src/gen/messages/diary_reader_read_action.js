/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Diary_Reader_Read_ActionInputs */

const en_diary_reader_read_action = /** @type {(inputs: Diary_Reader_Read_ActionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Read the original diary`)
};

const ko_diary_reader_read_action = /** @type {(inputs: Diary_Reader_Read_ActionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`원본 일기 보기`)
};

/**
* | output |
* | --- |
* | "Read the original diary" |
*
* @param {Diary_Reader_Read_ActionInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const diary_reader_read_action = /** @type {((inputs?: Diary_Reader_Read_ActionInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Diary_Reader_Read_ActionInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_diary_reader_read_action(inputs)
	return ko_diary_reader_read_action(inputs)
});