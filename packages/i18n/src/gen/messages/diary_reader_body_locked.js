/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Diary_Reader_Body_LockedInputs */

const en_diary_reader_body_locked = /** @type {(inputs: Diary_Reader_Body_LockedInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`This day's diary is folded away.`)
};

const ko_diary_reader_body_locked = /** @type {(inputs: Diary_Reader_Body_LockedInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`이 날의 일기는 접혀 있어요.`)
};

/**
* | output |
* | --- |
* | "This day's diary is folded away." |
*
* @param {Diary_Reader_Body_LockedInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const diary_reader_body_locked = /** @type {((inputs?: Diary_Reader_Body_LockedInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Diary_Reader_Body_LockedInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_diary_reader_body_locked(inputs)
	return ko_diary_reader_body_locked(inputs)
});