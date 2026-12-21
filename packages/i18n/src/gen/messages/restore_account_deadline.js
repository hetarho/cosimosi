/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ date: NonNullable<unknown> }} Restore_Account_DeadlineInputs */

const en_restore_account_deadline = /** @type {(inputs: Restore_Account_DeadlineInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`It will be permanently removed on ${i?.date}.`)
};

const ko_restore_account_deadline = /** @type {(inputs: Restore_Account_DeadlineInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`${i?.date}에 완전히 정리돼요.`)
};

/**
* | output |
* | --- |
* | "It will be permanently removed on {date}." |
*
* @param {Restore_Account_DeadlineInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const restore_account_deadline = /** @type {((inputs: Restore_Account_DeadlineInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Restore_Account_DeadlineInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_restore_account_deadline(inputs)
	return ko_restore_account_deadline(inputs)
});