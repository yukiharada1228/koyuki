/** @jsx h */
import test from "node:test";
import assert from "node:assert/strict";
import {
  h,
  Fragment,
  createContext,
  useContext,
  defineOperation,
  Operation,
  createApplication,
  ok,
} from "./framework/index.js";
test("conditional components and arrays compose under their nearest Provider without mount IO", async () => {
  const Actor = createContext<string>();
  let saves = 0;
  const submit = defineOperation("conditional.submit", () => {
    const actor = useContext(Actor);
    return {
      load: async (input: number) => ok({ input, actor }),
      execute: (value: { input: number; actor: string }) => ok(value),
      save: async (value: { input: number; actor: string }) => {
        saves++;
        return ok(value);
      },
    };
  });
  function Optional({ enabled }: { enabled: boolean }) {
    return enabled ? <Operation operation={submit} /> : null;
  }
  function Nothing() {
    return false;
  }
  const app = createApplication(
    <Actor.Provider value="outer">
      <Fragment>
        <Nothing />
        {false && <Operation operation={submit} />}
        <Actor.Provider value="inner">
          <Optional enabled={true} />
        </Actor.Provider>
        {undefined}
        {null}
      </Fragment>
    </Actor.Provider>,
  );
  assert.equal(saves, 0);
  assert.deepEqual(
    await app.execute(submit, 7),
    ok({ input: 7, actor: "inner" }),
  );
  assert.equal(saves, 1);
  const hidden = createApplication(
    <Actor.Provider value="other">
      <Optional enabled={false} />
    </Actor.Provider>,
  );
  assert.throws(() => hidden.execute(submit, 1), /UnregisteredOperation/);
  if (false) {
    // @ts-expect-error Component props remain checked for null-returning components.
    void (<Optional enabled="yes" />);
  }
});
test("one ordinary operation table registers components without repeated names", async () => {
  const a = defineOperation("table.a", () => ({
    load: async (n: number) => ok(n),
    execute: (n: number) => ok(n + 1),
    save: async (n: number) => ok(n),
  }));
  const b = defineOperation("table.b", () => ({
    load: async (text: string) => ok(text),
    execute: (text: string) => ok(text.length),
    save: async (n: number) => ok(n),
  }));
  const operations = { a, b };
  const app = createApplication(
    <Fragment>
      {Object.values(operations).map((operation) => (
        <Operation key={operation.name} operation={operation} />
      ))}
    </Fragment>,
  );
  assert.deepEqual(await app.execute(operations.a, 1), ok(2));
  assert.deepEqual(await app.execute(operations.b, "abc"), ok(3));
  if (false) {
    // @ts-expect-error Individual inputs survive heterogeneous JSX registration.
    void app.execute(operations.b, 1);
  }
});
