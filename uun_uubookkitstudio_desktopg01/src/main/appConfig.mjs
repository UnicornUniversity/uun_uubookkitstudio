// What uuBookKit Studio sets in the shared core at start.
import { setPrerequisiteDefaults, setGithubRepo } from "@uun/uustudio-core";

export const APP_NAME = "uuBookKit Studio";
export const GITHUB_REPO = "UnicornUniversity/uun_uubookkitstudio";

/** Plugins the agent works with: uuBookKit (content, attachments), uu5 Bricks (uu5string), uuBml diagrams, source documents. */
export const PREREQUISITES = {
  required: ["uu5bricks"],
  recommended: ["uu5-development"],
  extra: [
    {
      marketplace: { name: "uu-business-products-mp", source: "ssh://git@uucodebase.plus4u.net:9422/aef3057e3d70156f0f2e9e7c733c1427/uu-business-products-mp.git" },
      required: ["uubookkit"],
      recommended: ["uu-uubml-diagram", "uumanagementkit"],
    },
  ],
};

export function configureCore() {
  setPrerequisiteDefaults(PREREQUISITES);
  setGithubRepo(GITHUB_REPO);
}
