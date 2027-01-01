# Équipe Green World : seconde implémentation, écrite à part depuis le résumé de la brochure, pour recouper src/lib/equipe-gw.ts.
# Produit src/test/equipe-gw-reference.json (équipes fictives tirées au hasard + résultats attendus).
# Usage : python3 scripts/verification/equipe-gw-reference.py
import json, sys
PCT={0:0,1:0,2:5,3:20,4:25,5:30,6:35,7:40,8:45}
MIN={0:0,1:0,2:0,3:10,4:10,5:20,6:30,7:40,8:50}
OPT={4:(1000,2000,1000),5:(4000,8000,16000),6:(20000,40000,80000),7:(80000,160000,320000),8:(320000,640000,1280000)}
LEAD={5:(500,[1]),6:(800,[1,.5,.5]),7:(1600,[1,.5,.5,.5,.5]),8:(2500,[1,1,.5,.5,.5,.3,.2,.2])}
LASTGEN={3:3,4:5,5:7,6:8,7:9,8:10}
def per(d):
    y,m,j=map(int,d[:10].split('-'))
    if j>25: m+=1
    if m>12: y+=1;m=1
    return f"{y:04d}-{m:02d}"
def nxt(p):
    y,m=map(int,p.split('-')); m+=1
    if m>12: y+=1;m=1
    return f"{y:04d}-{m:02d}"
def run(data):
    mem={m['membre_id']:m for m in data['membres']}; P=data['periode']
    moi=next((k for k,m in mem.items() if m['est_moi']),None)
    bv={}
    for a in data['achats']: bv[(a['membre_id'],a['periode'])]=bv.get((a['membre_id'],a['periode']),0)+a['bv']
    start=min([P]+[a['periode'] for a in data['achats']]+[per(m['date_entree']) for m in mem.values() if m['date_entree']])
    periods=[];p=start
    while p<=P: periods.append(p); p=nxt(p)
    rank={k:0 for k in mem}; cum={k:m['bv_initial'] for k,m in mem.items()}; prevrank=None; first={}
    def members_in(p): return [k for k,m in mem.items() if m['est_moi'] or not m['date_entree'] or per(m['date_entree'])<=p or bv.get((k,p),0)>0]
    def par(k,inc):
        q=mem[k]['parrain_id']
        return q if q in inc else (moi or 'ROOT')
    for p in periods:
        inc=set(members_in(p))
        for k in inc:
            b=bv.get((k,p),0); cum[k]+=b
            if b>0 and k not in first: first[k]=p
        kids={}
        for k in inc:
            if k==moi: continue
            kids.setdefault(par(k,inc),[]).append(k)
        def sub(k): 
            out=[k]
            for c in kids.get(k,[]): out+=sub(c)
            return out
        newrank={}
        def rk(k):  # rank at end of p, recursive
            if k in newrank: return newrank[k]
            for c in kids.get(k,[]): rk(c)
            grp=sub(k); c_bv=sum(cum[x] for x in grp)
            best=lambda c: max(newrank[x] for x in sub(c))
            r=0
            if mem[k]['kit_achete'] or cum[k]>0: r=1
            if r==1 and cum[k]>=80: r=2
            if r==2 and cum[k]>=250: r=3
            if r==3:
                for s in range(4,9):
                    nets=sum(1 for c in kids.get(k,[]) if best(c)>=s-1)
                    a,b2,cc=OPT[s]
                    if (nets>=3 and c_bv>=a) or (nets>=2 and c_bv>=b2) or cum[k]>=cc: r=s
                    else: break
            newrank[k]=max(r,rank[k],mem[k]['rang_initial']); return newrank[k]
        for k in inc: rk(k)
        prevrank=dict(rank); rank.update(newrank); last=(inc,kids,sub)
    inc,kids,sub=last
    res={}
    for k in inc:
        grp=sub(k)
        res[k]={'rang':rank[k],'avant':prevrank.get(k,0),'cbv':round(sum(cum[x] for x in grp),4),'gbv':round(sum(bv.get((x,P),0) for x in grp),4)}
    if not moi: return {'membres':res,'bonus':None}
    R=rank[moi]; pm=bv.get((moi,P),0)
    depth={}
    def walk(k,d):
        depth[k]=d
        for c in kids.get(k,[]): walk(c,d+1)
    walk(moi,0)
    direct=PCT[R]*pm/100
    ind=0
    if R>=3:
        def w(k,mx):
            nonlocal ind
            m=max(mx,PCT[rank[k]]); ind+=max(0,PCT[R]-m)*bv.get((k,P),0)/100
            for c in kids.get(k,[]): w(c,m)
        for c in kids.get(moi,[]): w(c,0)
    spons=0
    for k in inc:
        if k==moi or first.get(k)!=P or mem[k]['bv_initial']>0 or mem[k]['rang_initial']>1: continue
        g=depth[k]; base=min(bv.get((k,P),0),80)
        t=0
        if g==1: t=41 if R>=3 else (20 if R==2 else 0)
        elif R>=3 and g<=LASTGEN[R]: t=1
        spons+=t*base/100
    lead=0
    if R in LEAD:
        need,rates=LEAD[R]; gm=sum(bv.get((x,P),0) for x in sub(moi))
        deps=sum(1 for c in kids.get(moi,[]) if sum(bv.get((x,P),0) for x in sub(c))>=2000 and max(rank[x] for x in sub(c))>=3)
        if gm>=need and (R!=6 or deps>=1):
            def g_of(k):
                s=bv.get((k,P),0)
                for c in kids.get(k,[]):
                    if rank[c]<R: s+=g_of(c)
                return s
            def w2(k,gen):
                nonlocal lead
                if rank[k]>=R:
                    gen+=1
                    if gen<=len(rates): lead+=rates[gen-1]*g_of(k)/100
                for c in kids.get(k,[]): w2(c,gen)
            for c in kids.get(moi,[]): w2(c,0)
    vals={'direct':direct,'indirect':ind,'parrainage':spons,'leadership':lead}
    if pm<MIN[R]: vals={k:0 for k in vals}
    return {'membres':res,'bonus':{k:round(v,2) for k,v in vals.items()}}
import random, os
def gen(seed):
    rnd=random.Random(seed); n=rnd.randint(2,25)
    ids=['moi']+[f'm{i}' for i in range(1,n)]
    mem=[]
    for i,k in enumerate(ids):
        par=None if i==0 else rnd.choice(ids[:i]) if rnd.random()<.9 else None
        y=rnd.choice([2026,2027]); mo=rnd.randint(1,12) if y==2026 else 1
        mem.append({'membre_id':k,'nom':k,'telephone':'','code_distributeur':'','parrain_id':par,
          'date_entree':None if rnd.random()<.15 else f'{y}-{mo:02d}-{rnd.randint(1,28):02d}',
          'kit_achete':rnd.random()<.9,'rang_initial':rnd.choice([0]*8+[1,2,3,4,5]),'bv_initial':rnd.choice([0]*5+[50,300,1500,20000]),
          'notes':'','est_moi':i==0})
    scale=rnd.choice([1,10,100,1000]); achats=[]
    for k in ids:
        for mo in ['2026-10','2026-11','2026-12','2027-01']:
            if rnd.random()<.6: achats.append({'membre_id':k,'periode':mo,'bv':round(rnd.random()*scale*rnd.choice([1,3,10]),1)})
    return {'membres':mem,'achats':achats,'periode':rnd.choice(['2026-12','2027-01','2027-02'])}
if __name__=='__main__':
    cas=[]
    for s in range(40):
        d=gen(s); d['attendu']=run(d); cas.append(d)
    sortie=os.path.join(os.path.dirname(__file__),'..','..','src','test','equipe-gw-reference.json')
    with open(sortie,'w') as f: json.dump(cas,f,separators=(',',':'),ensure_ascii=False)
    print(len(cas),'cas écrits dans',os.path.normpath(sortie))
