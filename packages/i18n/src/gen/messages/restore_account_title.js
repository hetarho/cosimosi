/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Restore_Account_TitleInputs */

const en_restore_account_title = /** @type {(inputs: Restore_Account_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`This account was withdrawn`)
};

const ko_restore_account_title = /** @type {(inputs: Restore_Account_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`탈퇴한 계정이에요`)
};

/**
* | output |
* | --- |
* | "This account was withdrawn" |
*
* @param {Restore_Account_TitleInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const restore_account_title = /** @type {((inputs?: Restore_Account_TitleInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Restore_Account_TitleInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_restore_account_title(inputs)
	return ko_restore_account_title(inputs)
});