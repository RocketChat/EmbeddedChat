import test from "node:test";
import assert from "node:assert/strict";
import { hasElement } from "./hasElement";
import { hasElements } from "./hasElements";
import { getInitialValue } from "./getInitialValue";
import { extractInitialStateFromLayout } from "./extractInitialStateFromLayout";

test("hasElement and hasElements safely guard nullish and malformed blocks", () => {
  assert.equal(hasElement(null), false);
  assert.equal(hasElement(undefined), false);
  assert.equal(hasElement("invalid"), false);
  assert.equal(hasElement({ element: null }), false);
  assert.equal(hasElement({ element: { type: "button" } }), true);

  assert.equal(hasElements(null), false);
  assert.equal(hasElements(undefined), false);
  assert.equal(hasElements({ elements: null }), false);
  assert.equal(hasElements({ elements: "not-an-array" }), false);
  assert.equal(hasElements({ elements: [] }), true);
});

test("getInitialValue resolves supported element shapes and handles nullish inputs", () => {
  assert.equal(getInitialValue(null), undefined);
  assert.equal(getInitialValue(undefined), undefined);
  assert.equal(getInitialValue("invalid"), undefined);

  assert.equal(getInitialValue({ type: "plain_text_input" }), "");
  assert.equal(
    getInitialValue({ type: "plain_text_input", initialValue: "hello" }),
    "hello"
  );
  assert.equal(getInitialValue({ initialTime: "09:30" }), "09:30");
  assert.equal(getInitialValue({ initialDate: "2027-01-01" }), "2027-01-01");
  assert.equal(getInitialValue({ initialOption: null }), undefined);
  assert.equal(
    getInitialValue({ initialOption: { value: "opt_a" } }),
    "opt_a"
  );
  assert.equal(getInitialValue({ initialOptions: null }), undefined);
  assert.deepEqual(
    getInitialValue({
      initialOptions: [{ value: "opt_1" }, null, { value: "opt_2" }],
    }),
    ["opt_1", "opt_2"]
  );
});

test("extractInitialStateFromLayout extracts actionable values and ignores invalid entries", () => {
  assert.deepEqual(extractInitialStateFromLayout(null), {});
  assert.deepEqual(extractInitialStateFromLayout(undefined), {});

  const layout = [
    null,
    "invalid-block",
    {
      blockId: "section_1",
      accessory: {
        actionId: "overflow_1",
        initialOption: { value: "edit" },
      },
    },
    {
      blockId: "input_1",
      element: {
        type: "plain_text_input",
        actionId: "title_input",
      },
    },
    {
      blockId: "actions_1",
      elements: [
        null,
        {
          actionId: "multi_select_1",
          initialOptions: [{ value: "a" }, { value: "b" }],
        },
        {
          actionId: 123,
          initialValue: "ignored-non-string-actionId",
        },
      ],
    },
  ];

  assert.deepEqual(extractInitialStateFromLayout(layout), {
    overflow_1: { value: "edit", blockId: "section_1" },
    title_input: { value: "", blockId: "input_1" },
    multi_select_1: { value: ["a", "b"], blockId: "actions_1" },
  });
});
