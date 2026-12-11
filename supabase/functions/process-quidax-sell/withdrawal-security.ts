type WithdrawalClient = { rpc: (name:string,args:Record<string,unknown>) => PromiseLike<{data:unknown,error:{message?:string}|null}> };
export async function reserveWithdrawal(supabase:WithdrawalClient,userId:string,amount:number,pin:unknown,reference:string):Promise<void>{
 const {data,error}=await supabase.rpc("reserve_withdrawable_balance",{p_user_id:userId,p_amount:amount,p_pin:typeof pin==="string"?pin:"",p_reference:reference});
 if(error) throw new Error("Unable to authorize withdrawal.");
 const messages:Record<string,string>={invalid_amount:"Invalid withdrawal amount.",insufficient_balance:"Insufficient withdrawable balance.",pin_not_set:"Please set up your transaction PIN first.",pin_locked:"Too many incorrect PIN attempts. Try again in 15 minutes.",duplicate_reference:"Duplicate withdrawal request."};
 if(data!=="ok") throw new Error(messages[String(data)]||"Incorrect transaction PIN.");
}
export async function refundWithdrawal(supabase:WithdrawalClient,reference:string):Promise<void>{
 const {data,error}=await supabase.rpc("refund_withdrawable_balance",{p_reference:reference});
 if(error||data!==true) throw new Error("Failed to refund withdrawal balance.");
}
export async function commitWithdrawal(supabase:WithdrawalClient,reference:string):Promise<void>{
 const {data,error}=await supabase.rpc("commit_withdrawable_balance",{p_reference:reference});
 if(error||data!==true) throw new Error("Failed to finalize withdrawal balance reservation.");
}