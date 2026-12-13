// Sharing rules with another author (a zip of the rules, or a .md / .txt): in @uun/uustudio-core (rulesShare.mjs), as in uuCourseKit
// Studio. The kind of the zip and the words of uuBookKit Studio are here.
import { configureRulesShare } from "@uun/uustudio-core/rulesShare";

export const KIND = "uubookkit-rules";
configureRulesShare({ kind: KIND, appName: "uuBookKit Studio", scopeName: { global: "pro všechny knihy", course: "knihy" } });

export * from "@uun/uustudio-core/rulesShare";
