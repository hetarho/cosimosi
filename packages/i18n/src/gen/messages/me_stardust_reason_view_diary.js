/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Me_Stardust_Reason_View_DiaryInputs */

const en_me_stardust_reason_view_diary = /** @type {(inputs: Me_Stardust_Reason_View_DiaryInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`While opening an original diary`)
};

const ko_me_stardust_reason_view_diary = /** @type {(inputs: Me_Stardust_Reason_View_DiaryInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`원본 일기를 펼치며`)
};

/**
* | output |
* | --- |
* | "While opening an original diary" |
*
* @param {Me_Stardust_Reason_View_DiaryInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const me_stardust_reason_view_diary = /** @type {((inputs?: Me_Stardust_Reason_View_DiaryInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Me_Stardust_Reason_View_DiaryInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_me_stardust_reason_view_diary(inputs)
	return ko_me_stardust_reason_view_diary(inputs)
});