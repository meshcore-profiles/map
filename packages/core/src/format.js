let numberLanguage = 'en';

export const setNumberLanguage = language => { numberLanguage = language; };

export const formatDecimal = (value, maximumDigits, minimumDigits = maximumDigits) => value.toLocaleString(numberLanguage, { minimumFractionDigits: minimumDigits, maximumFractionDigits: maximumDigits, useGrouping: false });
