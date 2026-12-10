"""Versioned IANA transitions for supported North American zones; no guessed offsets."""
import datetime as d,importlib.metadata,json,pathlib
from zoneinfo import ZoneInfo
ROOT=pathlib.Path(__file__).resolve().parents[2]
ZONES=['America/New_York','America/Chicago','America/Denver','America/Los_Angeles','Pacific/Honolulu','America/Vancouver','America/Edmonton','America/Toronto','America/Montreal','America/Halifax','America/Phoenix']
def main():
    start=int(d.datetime(2020,1,1,tzinfo=d.timezone.utc).timestamp());end=int(d.datetime(2041,1,1,tzinfo=d.timezone.utc).timestamp());zones={}
    for name in ZONES:
        zone=ZoneInfo(name)
        def offset(t):return int(d.datetime.fromtimestamp(t,d.timezone.utc).astimezone(zone).utcoffset().total_seconds())
        transitions=[[start,offset(start)]];previous=start
        for t in range(start+86400,end+1,86400):
            current=offset(t)
            if current!=transitions[-1][1]:
                lo,hi=previous,t
                while hi-lo>1:
                    mid=(lo+hi)//2
                    if offset(mid)==transitions[-1][1]:lo=mid
                    else:hi=mid
                transitions.append([hi,current])
            previous=t
        zones[name]=transitions
    data={'tzdata_package':importlib.metadata.version('tzdata'),'from':start,'until':end,'zones':zones}
    (ROOT/'supabase/functions/_shared/tz-transitions.js').write_text('// Generated from IANA tzdata, including 2026 Canadian rule changes.\nexport default '+json.dumps(data,separators=(',',':'))+';\n')
    print(json.dumps({'version':data['tzdata_package'],'zones':len(zones)}))
if __name__=='__main__':main()
