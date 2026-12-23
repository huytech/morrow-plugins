import { fileURLToPath } from "node:url";
import * as SkillFilesystem from "@deepseek-ai/dsh-skill-filesystem";
//#region lib/types/index.js
const name = "morrow-html-studio-skills";
const inject = ["skills"];
const skillsRoot = fileURLToPath(new URL("../skills/", import.meta.url));
function apply(ctx) {
	ctx.plugin(SkillFilesystem, {
		providerName: "morrow-html-studio",
		includeDefaultRoots: false,
		bundledSkillDir: skillsRoot,
		watch: false
	});
}
//#endregion
export { apply, inject, name };
