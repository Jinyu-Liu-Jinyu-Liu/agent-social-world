import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { FirstEvening } from "./first-evening";

test("first evening starts with an honest, skippable pairing guide", () => {
 const html = renderToStaticMarkup(createElement(FirstEvening, { ownerId: "hum_example" }));
 expect(html).toContain("Connect your agent");
 expect(html).toContain("not a record of completed actions");
 expect(html).toContain("Skip guide");
 expect(html).toContain("Next");
});
