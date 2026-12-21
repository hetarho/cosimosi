/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Diary_Reader_Read_Cost_LabelInputs */

const en_diary_reader_read_cost_label = /** @type {(inputs: Diary_Reader_Read_Cost_LabelInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Stardust to open the original diary`)
};

const ko_diary_reader_read_cost_label = /** @type {(inputs: Diary_Reader_Read_Cost_LabelInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`원본 일기를 여는 별가루`)
};

/**
* | output |
* | --- |
* | "Stardust to open the original diary" |
*
* @param {Diary_Reader_Read_Cost_LabelInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const diary_reader_read_cost_label = /** @type {((inputs?: Diary_Reader_Read_Cost_LabelInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Diary_Reader_Read_Cost_LabelInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_diary_reader_read_cost_label(inputs)
	return ko_diary_reader_read_cost_label(inputs)
});