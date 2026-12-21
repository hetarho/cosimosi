/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Diary_Reader_All_Let_GoInputs */

const en_diary_reader_all_let_go = /** @type {(inputs: Diary_Reader_All_Let_GoInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`No star was born from this diary.`)
};

const ko_diary_reader_all_let_go = /** @type {(inputs: Diary_Reader_All_Let_GoInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`이 일기에서 태어난 별은 없어요.`)
};

/**
* | output |
* | --- |
* | "No star was born from this diary." |
*
* @param {Diary_Reader_All_Let_GoInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const diary_reader_all_let_go = /** @type {((inputs?: Diary_Reader_All_Let_GoInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Diary_Reader_All_Let_GoInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_diary_reader_all_let_go(inputs)
	return ko_diary_reader_all_let_go(inputs)
});