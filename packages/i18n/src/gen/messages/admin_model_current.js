/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ provider: NonNullable<unknown>, model: NonNullable<unknown> }} Admin_Model_CurrentInputs */

const en_admin_model_current = /** @type {(inputs: Admin_Model_CurrentInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`Current: ${i?.provider} · ${i?.model}`)
};

const ko_admin_model_current = /** @type {(inputs: Admin_Model_CurrentInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`현재 설정: ${i?.provider} · ${i?.model}`)
};

/**
* | output |
* | --- |
* | "Current: {provider} · {model}" |
*
* @param {Admin_Model_CurrentInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const admin_model_current = /** @type {((inputs: Admin_Model_CurrentInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Admin_Model_CurrentInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_admin_model_current(inputs)
	return ko_admin_model_current(inputs)
});