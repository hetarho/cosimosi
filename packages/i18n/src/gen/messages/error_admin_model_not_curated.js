/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Error_Admin_Model_Not_CuratedInputs */

const en_error_admin_model_not_curated = /** @type {(inputs: Error_Admin_Model_Not_CuratedInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`This model is no longer in the reviewed list. Pick one from the refreshed list.`)
};

const ko_error_admin_model_not_curated = /** @type {(inputs: Error_Admin_Model_Not_CuratedInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`이 모델은 이제 검토된 목록에 없어요. 새로 불러온 목록에서 다시 골라 주세요.`)
};

/**
* | output |
* | --- |
* | "This model is no longer in the reviewed list. Pick one from the refreshed list." |
*
* @param {Error_Admin_Model_Not_CuratedInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const error_admin_model_not_curated = /** @type {((inputs?: Error_Admin_Model_Not_CuratedInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Error_Admin_Model_Not_CuratedInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_error_admin_model_not_curated(inputs)
	return ko_error_admin_model_not_curated(inputs)
});