// In-memory Blob store for the real route, with independent conditional writes.
const origin='https://pm-fixture.example';
const personalPath='pm-sync/state-v1.json',sharedPath='pm-sync/shared-v1.json';
async function boardFixture(initial=null) {
  const {makeHandler}=await import('../../api/pm-sync.mjs');
  const {BlobPreconditionFailedError,BlobNotFoundError}=await import('@vercel/blob');
  const records=new Map();
  let version=0;
  const blob={
    async get(path,{ifNoneMatch}) {
      const record=records.get(path);
      if(!record) return null;
      if(record.etag===ifNoneMatch) return {statusCode:304,blob:record};
      return {statusCode:200,blob:record,stream:new Response(JSON.stringify(record.state)).body};
    },
    async head(path) {
      if(!records.has(path)) throw new BlobNotFoundError();
      return records.get(path);
    },
    async put(path,text,options) {
      if(options.allowOverwrite) {
        if(!options.ifMatch||records.get(path)?.etag!==options.ifMatch) throw new BlobPreconditionFailedError();
      } else if(records.has(path)) throw Error('already exists');
      const record={state:JSON.parse(text),etag:'"test-'+ ++version+'"'};
      records.set(path,record);
      return record;
    }
  };
  if(initial) await blob.put(personalPath,JSON.stringify(initial),{});
  const handle=makeHandler({env:{PM_SYNC_ORIGIN:origin,PM_SYNC_SESSION_SECRET:'only-for-automated-tests-not-a-real-key',
    PM_SYNC_CODE_SHA256:'0'.repeat(64),BLOB_READ_WRITE_TOKEN:'mock-blob-token'},blob});
  const fetch=async(path,options={})=>{
    const headers=new Headers(options.headers);
    if(!headers.has('origin')) headers.set('origin',origin);
    return handle(new Request(origin+path,{...options,headers}));
  };
  return {origin,fetch,records,personalPath,sharedPath};
}
module.exports={boardFixture};
