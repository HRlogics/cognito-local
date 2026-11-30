import type { Context } from "../services/context";
import { Targets } from "./targets";

export type TargetName = keyof typeof Targets;

// aws-sdk v3 types a required member as `X: T | undefined`. RequiredMembers strips
// that undefined from a request's members and from the members of the shapes in its
// lists (AttributeType.Name), so handlers can rely on required members, as with v2.
// It is a type assertion only: missing required members are not rejected at runtime.
type Shallow<T> = {
  [K in keyof T]: Pick<T, K> extends Required<Pick<T, K>>
    ? Exclude<T[K], undefined>
    : T[K];
};
// the tuple keeps a list of string literals, such as DeliveryMediumType[], as it is
type Elements<V> = V extends readonly (infer U)[]
  ? [U] extends [object]
    ? Shallow<U>[]
    : V
  : V;
export type RequiredMembers<T> = {
  [K in keyof Shallow<T>]: Elements<Shallow<T>[K]>;
};

export type Target<Req extends {}, Res extends {}> = (
  ctx: Context,
  req: RequiredMembers<Req>,
) => Promise<Res>;

export const isSupportedTarget = (name: string): name is TargetName =>
  Object.keys(Targets).includes(name);
