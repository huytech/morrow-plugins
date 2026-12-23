---
name: html-studio
description: Design, build, review, or improve a polished standalone HTML page or small frontend experience. Use for landing pages, portfolios, product pages, branded microsites, interactive HTML demos, and responsive visual redesigns; do not use for backend-only work.
---

# HTML Studio

Produce a usable frontend, not a design explanation. Preserve the user's stack, content, brand assets, and requested scope.

## Workflow

1. Understand the product, audience, primary action, real content, available assets, and target devices. Inspect an existing project before choosing a new visual direction.
2. For a new page or broad redesign, run the UI/UX search workflow in [guides/ui-ux-pro-max/SKILL.md](guides/ui-ux-pro-max/SKILL.md). Use its smallest applicable search mode and verify that the result fits the actual domain.
3. Read [guides/frontend-design/SKILL.md](guides/frontend-design/SKILL.md) before establishing the visual system or implementing the main experience. Resolve conflicts in favor of the user's explicit requirements and the existing product design.
4. Build the working HTML/CSS/JavaScript. Use real or clearly disclosed content, responsive constraints, accessible semantics, stable media dimensions, visible focus, and restrained motion. Do not claim external forms, analytics, authentication, or APIs work unless they were connected and tested.
5. Test the result at representative mobile and desktop widths. Inspect screenshots when browser tooling is available; check overflow, overlap, empty media, interaction states, keyboard access, and reduced motion.
6. Read [guides/web-design-guidelines/SKILL.md](guides/web-design-guidelines/SKILL.md) only after an implementation exists. Apply its review against the actual files, fix material findings, and recheck the affected viewport or interaction.

## Delivery

- Keep the first screen useful; do not substitute a marketing explanation for the requested app or page.
- Use project-local assets and relative paths when the deliverable must work offline.
- Name placeholder or demo behavior honestly.
- Return the primary HTML artifact and briefly state what was verified.

## Resource paths

Resolve every relative path in a guide from that guide's own directory. UI/UX Pro Max search examples must invoke the packaged `guides/ui-ux-pro-max/scripts/search.py` by its absolute path when the working directory is elsewhere.
