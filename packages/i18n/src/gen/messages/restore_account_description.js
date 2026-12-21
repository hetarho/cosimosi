/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Restore_Account_DescriptionInputs */

const en_restore_account_description = /** @type {(inputs: Restore_Account_DescriptionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Restore it now and your diaries and stars come back as they were.`)
};

const ko_restore_account_description = /** @type {(inputs: Restore_Account_DescriptionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`지금 되돌리면 일기와 별이 그대로 돌아와요.`)
};

/**
* | output |
* | --- |
* | "Restore it now and your diaries and stars come back as they were." |
*
* @param {Restore_Account_DescriptionInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const restore_account_description = /** @type {((inputs?: Restore_Account_DescriptionInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Restore_Account_DescriptionInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_restore_account_description(inputs)
	return ko_restore_account_description(inputs)
});