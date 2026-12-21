/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Restore_Account_ExpiredInputs */

const en_restore_account_expired = /** @type {(inputs: Restore_Account_ExpiredInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`The time to restore this account has passed.`)
};

const ko_restore_account_expired = /** @type {(inputs: Restore_Account_ExpiredInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`되돌릴 수 있는 기간이 지났어요.`)
};

/**
* | output |
* | --- |
* | "The time to restore this account has passed." |
*
* @param {Restore_Account_ExpiredInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const restore_account_expired = /** @type {((inputs?: Restore_Account_ExpiredInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Restore_Account_ExpiredInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_restore_account_expired(inputs)
	return ko_restore_account_expired(inputs)
});