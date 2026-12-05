// The feel previews live in three files by subject; the engine loads them as one kind.
import { scenes as combat } from "./feel-combat.mjs";
import { scenes as motion } from "./feel-motion.mjs";
import { scenes as ui } from "./feel-ui.mjs";

export const scenes = { ...combat, ...motion, ...ui };
