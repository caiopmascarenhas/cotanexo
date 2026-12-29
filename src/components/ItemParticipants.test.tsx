import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import "../i18n";
import {ItemParticipants,invitesFor,type Memberships} from "./ItemParticipants";
import type {Invite} from "../services/invitations";
const invite=(id:string,status:Invite["status"],item_id="game"):Invite=>({id,owner_id:"owner",recipient_id:id,owner_email:"owner@example.test",recipient_email:id+"@example.test",recipient_nickname:id,kind:"game",item_id,label:"Game",status,paid:true});
const records=[invite("Alice","accepted"),invite("Bruno","pending"),invite("Removed","revoked"),invite("Declined","declined"),invite("Other","accepted","other")];
describe("in-card participant management",()=>{
 it("shows active invitations only for the selected game",()=>{
  expect(invitesFor(records,{kind:"game",id:"game"}).map(i=>i.id)).toEqual(["Alice","Bruno"]);
 });
 it("renders direct removal controls for accepted and pending members",()=>{
  const memberships:Memberships={items:records,friends:[],loading:false,failed:false,refresh:async()=>{}};
  const html=renderToStaticMarkup(<ItemParticipants target={{kind:"game",id:"game"}} memberships={memberships} onAdd={()=>{}} onRemove={()=>{}}/>);
  expect(html).toContain("Alice");expect(html).toContain("Bruno");expect(html).not.toContain("Removed");expect(html).not.toContain("Declined");expect(html).not.toContain("Other");
  expect((html.match(/class="icon-btn member-remove"/g)||[]).length).toBe(2);
 });
});
