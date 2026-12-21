/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Writing_Flow_Skipped_Dates_NoticeInputs */

const en_writing_flow_skipped_dates_notice = /** @type {(inputs: Writing_Flow_Skipped_Dates_NoticeInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Sending this up moves your universe's time to this date. The unwritten days in between can no longer become stars.`)
};

const ko_writing_flow_skipped_dates_notice = /** @type {(inputs: Writing_Flow_Skipped_Dates_NoticeInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`이 일기를 띄우면 우주의 시간이 이 날짜로 넘어가요. 그 사이 쓰지 않은 날은 이제 별이 될 수 없어요.`)
};

/**
* | output |
* | --- |
* | "Sending this up moves your universe's time to this date. The unwritten days in between can no longer become stars." |
*
* @param {Writing_Flow_Skipped_Dates_NoticeInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const writing_flow_skipped_dates_notice = /** @type {((inputs?: Writing_Flow_Skipped_Dates_NoticeInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Writing_Flow_Skipped_Dates_NoticeInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_writing_flow_skipped_dates_notice(inputs)
	return ko_writing_flow_skipped_dates_notice(inputs)
});