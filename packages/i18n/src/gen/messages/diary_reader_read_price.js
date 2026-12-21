/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ cost: NonNullable<unknown> }} Diary_Reader_Read_PriceInputs */

const en_diary_reader_read_price = /** @type {(inputs: Diary_Reader_Read_PriceInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`Stardust ${i?.cost}`)
};

const ko_diary_reader_read_price = /** @type {(inputs: Diary_Reader_Read_PriceInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`별가루 ${i?.cost}`)
};

/**
* | output |
* | --- |
* | "Stardust {cost}" |
*
* @param {Diary_Reader_Read_PriceInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const diary_reader_read_price = /** @type {((inputs: Diary_Reader_Read_PriceInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Diary_Reader_Read_PriceInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_diary_reader_read_price(inputs)
	return ko_diary_reader_read_price(inputs)
});