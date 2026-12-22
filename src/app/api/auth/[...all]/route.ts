import { auth } from "@/lib/server/auth";
export const GET = (r: Request) => auth().handler(r);
export const POST = (r: Request) => auth().handler(r);
