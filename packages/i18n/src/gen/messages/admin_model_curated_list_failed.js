/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Admin_Model_Curated_List_FailedInputs */

const en_admin_model_curated_list_failed = /** @type {(inputs: Admin_Model_Curated_List_FailedInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Couldn't fetch the model list, so the model can't change right now. The current setting stays in use.`)
};

const ko_admin_model_curated_list_failed = /** @type {(inputs: Admin_Model_Curated_List_FailedInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`모델 목록을 가져오지 못해서 지금은 바꿀 수 없어요. 현재 설정은 그대로 쓰여요.`)
};

/**
* | output |
* | --- |
* | "Couldn't fetch the model list, so the model can't change right now. The current setting stays in use." |
*
* @param {Admin_Model_Curated_List_FailedInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const admin_model_curated_list_failed = /** @type {((inputs?: Admin_Model_Curated_List_FailedInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Admin_Model_Curated_List_FailedInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_admin_model_curated_list_failed(inputs)
	return ko_admin_model_curated_list_failed(inputs)
});