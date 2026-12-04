const DIGITS = 5;

export const formatPosition = ({ lat, lon }) => `${lat.toFixed(DIGITS)}, ${lon.toFixed(DIGITS)}`;
