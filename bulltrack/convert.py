import numpy as np, onnx, shlex
from onnx import helper, numpy_helper, TensorProto
lines=open('model/model.ncnn.param').read().split('\n')[2:]
B=open('model/model.ncnn.bin','rb').read(); pos=0
def take(n,flag=False):
    global pos
    dt=np.float32
    if flag:
        tag=int.from_bytes(B[pos:pos+4],'little');pos+=4
        if tag==0x01306B47: dt=np.float16
        else: assert tag==0,hex(tag)
    size=n*dt().itemsize
    a=np.frombuffer(B[pos:pos+size],dt).astype(np.float32);pos+=(size+3)//4*4
    return a
nodes=[];inits=[];chan={'in0':3}
def const(name,arr):
    inits.append(numpy_helper.from_array(np.asarray(arr),name));return name
def n(op,i,o,**k): nodes.append(helper.make_node(op,i,o,**k))
for ln in lines:
    if not ln.strip():continue
    t=ln.split();typ,name,ni,no=t[0],t[1],int(t[2]),int(t[3])
    I=t[4:4+ni];O=t[4+ni:4+ni+no];P={}
    for kv in t[4+ni+no:]:
        k,v=kv.split('=');k=int(k)
        if k<=-23300:P[-23300-k]=[float(x) for x in v.split(',')][1:]
        else:P[k]=float(v)
    g=lambda k,d=0:int(P.get(k,d))
    if typ=='Input':continue
    if typ=='MemoryData':
        w,h=g(0),g(1);a=take(w*max(1,h))
        const(O[0],a.reshape((1,h,w) if h else (1,w)));continue
    if typ in('Convolution','ConvolutionDepthWise'):
        out=g(0);kw=g(1);kh=g(11,kw);gr=g(7,1) if typ=='ConvolutionDepthWise' else 1;wn=g(6)
        W=take(wn,True);cin=wn//(out*kw*kh)*gr
        const(name+'_w',W.reshape(out,cin//gr,kh,kw))
        ins=[I[0],name+'_w']
        if g(5):const(name+'_b',take(out));ins.append(name+'_b')
        pl=g(4);pt=g(14,pl);s=g(3,1);sh=g(13,s);d=g(2,1);dh=g(12,d)
        assert g(9)==0
        n('Conv',ins,O,kernel_shape=[kh,kw],strides=[sh,s],pads=[pt,pl,pt,pl],dilations=[dh,d],group=gr)
    elif typ=='Swish':
        n('Sigmoid',[I[0]],[O[0]+'_s']);n('Mul',[I[0],O[0]+'_s'],O)
    elif typ=='Sigmoid':n('Sigmoid',I,O)
    elif typ=='Split':
        for o in O:n('Identity',I,[o])
    elif typ=='BinaryOp':
        op=['Add','Sub','Mul','Div'][g(0)]
        b=I[1] if not g(1) else const(name+'_s',np.array(P.get(2,0),np.float32))
        n(op,[I[0],b],O)
    elif typ=='Concat':n('Concat',I,O,axis=g(0)+1)
    elif typ=='Slice':
        sizes=[int(x) for x in P[0]];ax=g(1)+1
        if -233 in sizes:
            if sizes==[2,-233]: const(name+'_sz',np.array([2,1],np.int64));n('Split',[I[0],name+'_sz'],O,axis=ax);continue
            assert sizes==[-233,-233]
            n('Split',I,O,axis=ax,num_outputs=len(O))
        else:
            const(name+'_sz',np.array(sizes,np.int64));n('Split',[I[0],name+'_sz'],O,axis=ax)
    elif typ=='Reshape':
        shape=[1]+([g(2)] if 2 in P else [])+([g(1)] if 1 in P else [])+[g(0)]
        const(name+'_sh',np.array(shape,np.int64));n('Reshape',[I[0],name+'_sh'],O)
    elif typ=='Permute':
        o=g(0);assert o in(1,2)
        n('Transpose',I,O,perm=[0,1,3,2] if o==1 else [0,2,1,3])
    elif typ=='MatMul':
        b=I[1]
        if g(0):n('Transpose',[b],[name+'_t'],perm=[0,1,3,2]);b=name+'_t'
        n('MatMul',[I[0],b],O)
    elif typ=='Softmax':
        assert g(1)==1;n('Softmax',I,O,axis=g(0)+1)
    elif typ=='Pooling':
        assert g(0)==0;k=g(1);p=g(3)
        n('MaxPool',I,O,kernel_shape=[k,k],strides=[g(2,1)]*2,pads=[p]*4)
    elif typ=='Interp':
        assert g(0)==1
        const(name+'_sc',np.array([1,1,P[1],P[2]],np.float32))
        n('Resize',[I[0],'',name+'_sc'],O,mode='nearest',coordinate_transformation_mode='asymmetric',nearest_mode='floor')
    else:raise Exception(typ)
print('bytes used',pos,'of',len(B))
gr=helper.make_graph(nodes,'bt',[helper.make_tensor_value_info('in0',TensorProto.FLOAT,[1,3,640,640])],[helper.make_tensor_value_info('out0',TensorProto.FLOAT,[1,9,8400])],inits)
# large weights are stored as 16-bit to halve the download, and cast back when loaded
half=[];keep=[]
for t in inits:
    a=numpy_helper.to_array(t)
    if a.dtype==np.float32 and a.size>256:
        keep.append(numpy_helper.from_array(a.astype(np.float16),t.name+'_h'))
        half.append(helper.make_node('Cast',[t.name+'_h'],[t.name],to=TensorProto.FLOAT))
    else:keep.append(t)
del gr.initializer[:];gr.initializer.extend(keep)
rest=list(gr.node);del gr.node[:];gr.node.extend(half+rest)
m=helper.make_model(gr,opset_imports=[helper.make_opsetid('',18)]);m.ir_version=9
onnx.checker.check_model(m);onnx.save(m,'bulltrack.onnx')
