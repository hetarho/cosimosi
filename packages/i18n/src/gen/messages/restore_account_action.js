/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Restore_Account_ActionInputs */

const en_restore_account_action = /** @type {(inputs: Restore_Account_ActionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Restore account`)
};

const ko_restore_account_action = /** @type {(inputs: Restore_Account_ActionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`계정 되돌리기`)
};

/**
* | output |
* | --- |
* | "Restore account" |
*
* @param {Restore_Account_ActionInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const restore_account_action = /** @type {((inputs?: Restore_Account_ActionInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Restore_Account_ActionInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_restore_account_action(inputs)
	return ko_restore_account_action(inputs)
});