"""受限 unpickle：只允许内置的基础容器类型，任何其他全局对象都拒绝，因此不会执行文件里的代码。"""
import pickle, builtins, collections

ALLOWED = {("builtins", n) for n in ("dict", "list", "set", "frozenset", "tuple", "str", "int", "float", "bool", "bytes")}
ALLOWED |= {("collections", "OrderedDict"), ("collections", "defaultdict")}

class Safe(pickle.Unpickler):
    def find_class(self, module, name):
        if (module, name) in ALLOWED:
            return getattr(builtins if module == "builtins" else collections, name)
        raise pickle.UnpicklingError(f"blocked global: {module}.{name}")

def load(path):
    with open(path, "rb") as f:
        return Safe(f).load()
