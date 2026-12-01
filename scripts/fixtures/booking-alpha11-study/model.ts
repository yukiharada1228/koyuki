import * as v from 'valibot';
import {ok,err,type Result} from 'koyuki/core';
const id=v.pipe(v.string(),v.minLength(1),v.check(s=>s===s.trim()));
const BookingIdSchema=v.pipe(id,v.brand('BookingId'));
const ActorIdSchema=v.pipe(id,v.brand('ActorId'));
const time=v.pipe(v.number(),v.integer(),v.minValue(0),v.maxValue(Number.MAX_SAFE_INTEGER));
const version=v.pipe(v.number(),v.integer(),v.minValue(1),v.maxValue(Number.MAX_SAFE_INTEGER));
const details={title:v.pipe(v.string(),v.minLength(1),v.maxLength(100)),room:v.pipe(v.string(),v.minLength(1)),startsAt:time};
const common={id:BookingIdSchema,requestId:id};
const CreateSchema=v.object({...common,...details,operation:v.literal('create'),expectedVersion:v.literal(0)});
const ChangeSchema=v.object({...common,...details,operation:v.literal('change'),expectedVersion:version});
const CancelSchema=v.object({...common,operation:v.literal('cancel'),expectedVersion:version});
const commandSchema=v.variant('operation',[CreateSchema,ChangeSchema,CancelSchema]);
const bookingSchema=v.object({id:BookingIdSchema,owner:ActorIdSchema,...details,kind:v.picklist(['booked','cancelled']),version});
export type BookingId=v.InferOutput<typeof BookingIdSchema>;
export type ActorId=v.InferOutput<typeof ActorIdSchema>;
export type Booking=Readonly<v.InferOutput<typeof bookingSchema>>;
export type CreateInput=Readonly<v.InferOutput<typeof CreateSchema>>;
export type ChangeInput=Readonly<v.InferOutput<typeof ChangeSchema>>;
export type CancelInput=Readonly<v.InferOutput<typeof CancelSchema>>;
export type Command=CreateInput|ChangeInput|CancelInput;
const ActorRoleSchema=v.picklist(['member','admin']);
const PrincipalSchema=v.object({id:ActorIdSchema,role:ActorRoleSchema});
export type ActorRole=v.InferOutput<typeof ActorRoleSchema>;
export type Principal=Readonly<v.InferOutput<typeof PrincipalSchema>>;
export function parseRole(raw:unknown):ActorRole{return v.parse(ActorRoleSchema,raw);}
export function parsePrincipal(raw:unknown):Result<Principal,'InvalidActor'>{const r=v.safeParse(PrincipalSchema,raw);return r.success?ok(r.output):err('InvalidActor');}
export type Policy=Readonly<{cancellationHours:number}>;
export function parseBookingId(raw:unknown):Result<BookingId,'InvalidBookingId'>{const r=v.safeParse(BookingIdSchema,raw);return r.success?ok(r.output):err('InvalidBookingId');}
export function parseActor(raw:unknown):Result<ActorId,'InvalidActor'> {const r=v.safeParse(ActorIdSchema,raw);return r.success?ok(r.output):err('InvalidActor');}
export function parseCommand(raw:unknown):Result<Command,'InvalidInput'> {const r=v.safeParse(commandSchema,raw);return r.success?ok(r.output):err('InvalidInput');}
export function parseBooking(raw:unknown):Result<Booking,'InvalidBooking'> {const r=v.safeParse(bookingSchema,raw);return r.success?ok(r.output):err('InvalidBooking');}
export function parsePolicy(raw:unknown):Policy {return v.parse(v.object({cancellationHours:v.pipe(v.number(),v.minValue(0),v.maxValue(8760))}),raw);}
