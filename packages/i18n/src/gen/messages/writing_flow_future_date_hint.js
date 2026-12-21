/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Writing_Flow_Future_Date_HintInputs */

const en_writing_flow_future_date_hint = /** @type {(inputs: Writing_Flow_Future_Date_HintInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`The date can't be later than today.`)
};

const ko_writing_flow_future_date_hint = /** @type {(inputs: Writing_Flow_Future_Date_HintInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`오늘보다 뒤의 날짜로는 쓸 수 없어요.`)
};

/**
* | output |
* | --- |
* | "The date can't be later than today." |
*
* @param {Writing_Flow_Future_Date_HintInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const writing_flow_future_date_hint = /** @type {((inputs?: Writing_Flow_Future_Date_HintInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Writing_Flow_Future_Date_HintInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_writing_flow_future_date_hint(inputs)
	return ko_writing_flow_future_date_hint(inputs)
});