// The words of the interface, from `locales/`. They follow the language the app shows.
import { t as tr, type TranslationKey } from "nsh/i18n";

export { tr };

type Counted = TranslationKey extends infer K ? (K extends `${infer Stem}.one` ? Stem : never) : never;
/** A sentence with a number in it. `one` and `other` are written out whole in `locales/`. */
export const many = (key: Counted, n: number) => tr(`${key}.${n === 1 ? "one" : "other"}` as "flow.map.owed.other", { n });

type Maybe = string | boolean | undefined;
/** Things said one after another that make no sentence together, as a screen reader hears them. */
export const joined = (...all: Maybe[]) => all.filter(Boolean).join(tr("design.comma"));
/** Names of one kind in a row. */
export const listed = (names: readonly string[]) => names.join(tr("design.and"));
