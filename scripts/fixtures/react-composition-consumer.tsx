/** @jsx h */
import {
  h,
  Fragment,
  createApplication,
  createContext,
  useContext,
  defineOperation,
  Operation,
  ok,
} from "koyuki";
import { demo } from "./docs-quickstart.js";
const Actor = createContext<string>();
const operation = defineOperation("docs.conditional", () => {
  const actor = useContext(Actor);
  return {
    load: async (n: number) => ok({ n, actor }),
    execute: (input: { n: number; actor: string }) => ok(input),
    save: async (input: { n: number; actor: string }) => ok(input),
  };
});
function Business({ enabled }: { enabled: boolean }) {
  return enabled ? <Operation operation={operation} /> : null;
}
function Nothing() {
  return false;
}
const app = createApplication(
  <Actor.Provider value="owner">
    <Fragment>
      <Nothing />
      {false && <Operation operation={operation} />}
      <Business enabled={true} />
      {undefined}
    </Fragment>
  </Actor.Provider>,
);
const result = await app.execute(operation, 1);
if (!result.ok || result.value.actor !== "owner")
  throw Error("PublicCompositionFailed");
const other = defineOperation("docs.other", () => ({
  load: async (text: string) => ok(text),
  execute: (text: string) => ok(text.length),
  save: async (n: number) => ok(n),
}));
const table = { operation, other };
const tableApp = createApplication(
  <Actor.Provider value="owner">
    <Fragment>
      {Object.values(table).map((operation) => (
        <Operation operation={operation} />
      ))}
    </Fragment>
  </Actor.Provider>,
);
const length = await tableApp.execute(other, "abc");
if (!length.ok || length.value !== 3)
  throw Error("HeterogeneousOperationTableFailed");
const submitted = await demo();
if (!submitted.ok || submitted.value.kind !== "submitted")
  throw Error("DocsQuickStartFailed");
if (false) {
  // @ts-expect-error Registration of a heterogeneous table must not widen operation input.
  void tableApp.execute(other, 3);
  // @ts-expect-error Nullable components still validate their props.
  void (<Business enabled="yes" />);
}
console.log(
  "Documentation source and public conditional composition executed successfully.",
);
