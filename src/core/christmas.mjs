// Christmas in the app: from Christmas Eve to the second day of Christmas, by the clock of the device. At midnight it is over by itself.
export function isChristmas(date){return date.getMonth()===11&&date.getDate()>=24&&date.getDate()<=26;}
