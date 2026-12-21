import json,re,collections,glob
d=json.load(open('out/links.json')); t=json.load(open('raw/fresh.json'))
prog=d['programme']; cast=[list(r) for r in d['cast']]
per={}; raw={}
for tab in ("Performers","Kabuki Performers","Bunraku Performers"):
    if tab!="Performers": continue
    for r in t[tab][1:]:
        if r and r[0]: per.setdefault(re.sub(r"[（(].*?[）)]|\s+","",r[1]),[]).append(r[0])
VAR=str.maketrans({'髙':'高','凜':'凛','藏':'蔵','櫻':'桜','邊':'辺','澤':'沢','廣':'広','﨑':'崎','眞':'真'})
pern={k.translate(VAR):v for k,v in per.items()}
def pid(n):
    h=per.get(n) or pern.get(n.translate(VAR)) or []
    return h[0] if len(h)==1 else ""
SP={"半蔔":"半蔀","玉蔓":"玉鬘","末広":"末広かり","魚説経":"魚説法","舟弁慶":"船弁慶","西行櫻":"西行桜","絃上":"玄象"}
items=collections.defaultdict(list)
for r in prog[1:]: items[r[1]].append(r)
def find_item(lid,piece):
    m=re.match(r"(.*?)#(\d)$",piece); nth=int(m.group(2)) if m else 1
    if m: piece=m.group(1)
    kind=None
    if piece.startswith("*"):
        parts=piece[1:].split()
        if len(parts)<2: return ""
        kind,piece=parts[0],parts[1]
    c=[r for r in items[lid] if r[7] and (r[7]==piece or SP.get(r[7],r[7])==SP.get(piece,piece) or r[7].translate(VAR)==piece.translate(VAR))]
    if kind: c=[r for r in c if r[5]==kind] or []
    elif len(c)>1:
        full=[r for r in c if r[11]=="Full"]
        if m: c=c[nth-1:nth]
        elif len(full)==1: c=full
    return c[0][0] if len(c)==1 else ""
RT={"シテ":"Shite (lead role)","ワキ":"Waki (secondary role)","ツレ":"Tsure (companion)","ワキツレ":"Waki-tsure","アイ":"Ai-kyogen (interlude)","間狂言":"Ai-kyogen (interlude)",
"アド":"Ado (Kyogen second role)","子方":"Kokata (child role)","トモ":"Tomo (attendant)","笛":"Flute (fue)","小鼓":"Small hand drum (kotsuzumi)","小鼓頭取":"Lead kotsuzumi","頭取":"Lead kotsuzumi","脇鼓":"Supporting kotsuzumi",
"大鼓":"Hip drum (otsuzumi)","太鼓":"Stick drum (taiko)","囃子":"Musician (hayashi)","後見":"Stage attendant (koken)","鐘後見":"Bell attendant","地謡":"Chorus (jiutai)","地頭":"Chorus leader (jigashira)",
"翁":"Okina","三番叟":"Sanbaso","千歳":"Senzai","面箱":"Mask-box bearer","面箱持":"Mask-box bearer","立方":"Dancer"}
by=collections.defaultdict(list)
for r in cast[1:]: by[r[1]].append(r)
stats=collections.Counter(); miss=[]; nomatch=collections.Counter()
for f in sorted(glob.glob('roles/b*.txt')):
    lid=src=None
    for line in open(f,encoding='utf-8'):
        line=line.rstrip("\n")
        if not line or line.startswith("#"): continue
        if line.startswith("@"): lid,src=line[1:].split("|"); assert lid in items or lid in by, lid; continue
        p=line.split("|")+["",""]; piece,role,name,note=p[0],p[1],p[2],p[3]
        shows=""
        if note in("朝の部","昼の部"): shows,note=note,""
        item=find_item(lid,piece) if piece not in("*","") else ""
        label=""
        if piece.startswith("*") and len(piece)>1 and not item: label=piece[1:]
        elif piece and not piece.startswith("*") and not item: miss.append((lid,piece)); label=piece
        base=re.split(r"[（(]",role)[0].strip()
        rt=RT.get(base,"") or ("Named for this piece (role label not printed)" if item and not role else "")
        if label: note=(note+"; " if note else "")+"In: "+label
        P=pid(name)
        if not P: nomatch[name]+=1
        ex=next((r for r in by[lid] if r[5].translate(VAR)==name.translate(VAR) and not r[3] and not r[6] and not r[-1].startswith("§")),None)
        if ex:
            ex[3]=item; ex[6]=role; ex[7]=rt; ex[9]=shows or ex[9]; ex[10]=src; ex[11]="§"+note; stats['updated']+=1
            if P and not ex[4]: ex[4]=P
        else:
            n=max([int(r[0][-2:]) for r in by[lid]]+[0])+1
            row=[f"{lid}-C{n:02d}",lid,"Listings",item,P,name,role,rt,"",shows,src,"§"+(note or ("" if P else "No row in the Performers tabs yet"))]
            cast.append(row); by[lid].append(row); stats['added']+=1
for r in cast[1:]:
    if r[11].startswith("§"): r[11]=r[11][1:]
    if not r[4] and not r[11]: r[11]="No row in the Performers tabs yet"
json.dump(cast,open('out/cast2.json','w'),ensure_ascii=False)
print(stats,len(cast)-1,"rows; with role",sum(bool(r[6]) for r in cast[1:]),"with item",sum(bool(r[3]) for r in cast[1:]),"linked",sum(bool(r[4]) for r in cast[1:]))
print("pieces not matched to a programme item:",miss)
print("names without profile:",len(nomatch))
ids=[r[0] for r in cast[1:]]; assert len(ids)==len(set(ids))
assert [r[0] for r in cast[1:1091]]==[r[0] for r in d['cast'][1:]]
