export const BIO_LIMIT: number;
export const BIO_SOURCE_LIMIT: number;
export type BioNode = {text:string} | {tag:string;children:BioNode[]};
export function parseBio(source:string):BioNode[];
export function bioVisibleText(source:string):string;
export function bioLength(source:string):number;
export function bioValid(source:string):boolean;
export function normalizeBio(source:string):string;
