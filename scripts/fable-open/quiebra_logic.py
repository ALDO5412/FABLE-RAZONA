"""Reviewed function-body editing grant, separate from source/citation/access gates.

Only explicitly scoped pure computations or presentation helpers, only inside body
segments, never their input guards or module-level configuration.
"""
import ast
import re
from mediator import Rejected, require, SECRET_VALUE

# Name: number of immutable leading body statements. These are reviewed on the
# exact base revision. All other functions, imports and module statements remain identical.
FUNCTIONS={"evaluate_finances":4, "spec":0, "module_checklist":3}
# Pure expressions and local assignment only. No dynamic calls, imports, loops,
# external I/O, exception handling, introspection or attribute writes.
NODES=(ast.Assign,ast.Return,ast.Expr,ast.If,ast.IfExp,ast.Name,ast.Load,ast.Store,
       ast.Constant,ast.Dict,ast.Tuple,ast.List,ast.Set,ast.Subscript,ast.Slice,
       ast.BinOp,ast.UnaryOp,ast.BoolOp,ast.Compare,ast.Call,ast.Attribute,
       ast.GeneratorExp,ast.ListComp,ast.SetComp,ast.DictComp,ast.comprehension,
       ast.keyword,ast.operator,ast.unaryop,ast.boolop,ast.cmpop)
CALLS={"min","max","sum","abs","len","int","str","tuple","list","set","dict","sorted","enumerate","zip","range","any","all","round","Module","contrast_axes"}
METHODS={"split","get","items","values","keys","count","index","strip","lower","upper","replace","startswith","endswith"}
DENY_NAMES={"eval","exec","compile","open","globals","locals","vars","getattr","setattr","delattr","__import__","os","sys","subprocess","requests","socket","builtins","breakpoint","input","print","exit","quit"}
FINANCE_KEYS={"moneda","neto_estimado","brecha_pasivo","cobertura_maxima_ppm"}
CHECKLIST_IMMUTABLE={"module","id","required_facts","required_contrast_axes","required_controls","official_discovery_sources","ready_for_cases"}

def top_function(tree,name):
    found=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name==name]
    require(len(found)==1,"FUNCTION_NOT_FOUND")
    return found[0]

def last_return(fn):
    require(isinstance(fn.body[-1],ast.Return) and isinstance(fn.body[-1].value,ast.Dict),"RETURN_CONTRACT")
    value=fn.body[-1].value
    require(all(isinstance(k,ast.Constant) and type(k.value) is str for k in value.keys),"RETURN_KEYS")
    keys=[k.value for k in value.keys]
    require(len(keys)==len(set(keys)),"RETURN_KEYS")
    return dict(zip(keys,value.values))

def construct_logic(raw,first,last,replacement,start,end):
    require(all(type(x) is int for x in (first,last,start,end)) and 1<=start<=first<=last<=end and last-first<=5,"LINE_SCOPE")
    require(type(replacement) is str and 0<len(replacement.encode())<=1000 and
            not SECRET_VALUE.search(replacement) and all(c=="\n" or ord(c)>=32 for c in replacement),"REPLACEMENT_FORMAT")
    require(len(replacement.splitlines())<=8,"REPLACEMENT_LINES")
    lines=raw.decode().splitlines(keepends=True)
    require(last<=len(lines),"LINE_SCOPE")
    old="".join(lines[first-1:last]).rstrip("\r\n")
    require(old!=replacement and replacement==replacement.rstrip("\r\n"),"LINE_CHANGE")
    require(not any(x.strip().startswith("#") for x in replacement.splitlines()),"COMMENT_DENIED")
    try:
        before=ast.parse(raw)
        newline="\r\n" if lines[last-1].endswith("\r\n") else "\n" if lines[last-1].endswith("\n") else ""
        after_bytes=("".join(lines[:first-1])+replacement+newline+"".join(lines[last:])).encode()
        after=ast.parse(after_bytes)
        selected=[name for name in FUNCTIONS if any(isinstance(n,ast.FunctionDef) and n.name==name and n.lineno<first<=last<=n.end_lineno for n in before.body)]
        require(len(selected)==1,"FUNCTION_SCOPE")
        name=selected[0]; a=top_function(before,name); b=top_function(after,name)
        prefix=FUNCTIONS[name]
        require(len(a.body)>prefix and len(b.body)>prefix and first>=a.body[prefix].lineno,"INPUT_GUARD_PROTECTED")
        require([ast.dump(n) for n in a.body[:prefix]]==[ast.dump(n) for n in b.body[:prefix]],"INPUT_GUARD_CHANGED")
        # Permit only safe local data expressions; inspect the entire candidate
        # suffix, not merely the supplied fragment.
        local_names={x.arg for x in b.args.args}
        local_names.update(n.id for statement in b.body for n in ast.walk(statement) if isinstance(n,ast.Name) and isinstance(n.ctx,ast.Store))
        for statement in b.body[prefix:]:
            for n in ast.walk(statement):
                require(isinstance(n,NODES),"SYNTAX_DENIED")
                if isinstance(n,ast.Name):
                    require(not n.id.startswith("_") and n.id not in DENY_NAMES,"NAME_DENIED")
                    if isinstance(n.ctx,ast.Store):
                        require(n.id in local_names and n.id not in CALLS and not n.id.isupper(),"ASSIGNMENT_DENIED")
                if isinstance(n,ast.Attribute):
                    require(not n.attr.startswith("_") and isinstance(n.ctx,ast.Load),"ATTRIBUTE_DENIED")
                if isinstance(n,ast.Assign):
                    require(all(isinstance(t,ast.Name) for t in n.targets),"ASSIGNMENT_DENIED")
                if isinstance(n,ast.Call):
                    require((isinstance(n.func,ast.Name) and n.func.id in CALLS) or
                        (isinstance(n.func,ast.Attribute) and n.func.attr in METHODS and isinstance(n.func.value,ast.Name) and n.func.value.id in local_names),"CALL_DENIED")
        require(sum(isinstance(n,ast.Return) for stmt in b.body[prefix:] for n in ast.walk(stmt))==1,"EXTRA_RETURN_DENIED")
        if name=="evaluate_finances":
            ra,rb=last_return(a),last_return(b)
            require(set(ra)==set(rb)==FINANCE_KEYS and ast.dump(ra["moneda"])==ast.dump(rb["moneda"]),"FINANCE_CONTRACT")
        elif name=="module_checklist":
            require(len(b.body[prefix:])==1,"CHECKLIST_BODY_PROTECTED")
            ra,rb=last_return(a),last_return(b)
            require(set(ra)==set(rb) and all(ast.dump(ra[k])==ast.dump(rb[k]) for k in CHECKLIST_IMMUTABLE),"CHECKLIST_GUARD_CHANGED")
        elif name=="spec":
            require(isinstance(b.body[-1],ast.Return) and isinstance(b.body[-1].value,ast.Call) and
                    isinstance(b.body[-1].value.func,ast.Name) and b.body[-1].value.func.id=="Module" and
                    len(b.body[-1].value.args)==4 and not b.body[-1].value.keywords,"MODULE_CONTRACT")
        a.body=[ast.Pass()];b.body=[ast.Pass()]
        require(ast.dump(before)==ast.dump(after),"OUTSIDE_FUNCTION_CHANGED")
        return old,after_bytes,name
    except (SyntaxError,ValueError,TypeError) as exc:
        raise Rejected("PYTHON_SYNTAX_REJECTED") from None
