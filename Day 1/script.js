const effectStack = [];
let activeEffect = null;

function cleanup(run) {
	run.deps.forEach((dep) => dep.delete(run));
	run.deps.length = 0;
}

function effect(fn) {
	const run = () => {
		cleanup(run);
		activeEffect = run;
		effectStack.push(run);
		try {
			fn();
		} finally {
			effectStack.pop();
			activeEffect = effectStack[effectStack.length - 1] || null;
		}
	};
	run.deps = [];
	run();
	return run;
}

function signal(value) {
	const subs = new Set();
	const read = () => {
		if (activeEffect) {
			subs.add(activeEffect);
			activeEffect.deps.push(subs);
		}
		return value;
	};
	const write = (next) => {
		const nextVal = typeof next === "function" ? next(value) : next;
		if (Object.is(nextVal, value)) return;
		value = nextVal;
		[...subs].forEach((run) => run());
	};
	return [read, write];
}

function computed(fn) {
	const [get, set] = signal();
	effect(() => set(fn()));
	return get;
}

function h(tag, props, ...children) {
    if (typeof tag === "function") {
        return tag({...(props || {}), children});
    }
	const el = document.createElement(tag);
	for (const key in props || {}) {
		applyProp(el, key, props[key]);
	}
	children.forEach((child) => appendChild(el, child));
	return el;
}

function applyProp(el, key, value) {
	if (key.startsWith("on") && typeof value === "function") {
		el.addEventListener(key.slice(2).toLowerCase(), value);
	} else if (typeof value === "function") {
		effect(() => setAttr(el, key, value()));
	} else {
		setAttr(el, key, value);
	}
}

function setAttr(el, key, value) {
	if (key === "class") {
		el.setAttribute("class", value == null ? "" : value);
		return;
	}
	if (key === "style" && typeof value === "object") {
		Object.assign(el.style, value);
		return;
	}
	if (key in el) {
		try {
			el[key] = value;
			return;
		} catch (_) {}
	}
	if (value == null || value === false) {
		el.removeAttribute(key);
	} else {
		el.setAttribute(key, value === true ? "" : value);
	}
}

function appendChild(parent, child) {
	if (child == null || child === false || child === true) return;
	if (Array.isArray(child)) {
		child.forEach((c) => appendChild(parent, c));
		return;
	}
	if (typeof child === "function") {
        const anchor = document.createComment("");
        parent.appendChild(anchor);
        let current = [];
        effect(() => {
            current.forEach(n => n.remove());
            current = toNode(child());
            current.forEach(n => parent.insertBefore(n, anchor));
        });
        return;
	}
    if (child instanceof Node) {
        parent.appendChild(child);
        return;
    }
    parent.appendChild(document.createTextNode(child));
}

function toNode(value) {
    if (value == null || value === false || value === true) return [];
    if (Array.isArray(value)) return value.flatMap(toNode);
    if (value instanceof Node) return [value];
    return [document.createTextNode(String(value))];
}

function Greeting({ name }) {
    return h('p', {}, `Hello, ${name}!`);
}

function App() {
    const [name, setName] = signal('Pragun');
    return h('div', {}, 
        h(Greeting, { name: name() }),
        h('input', { 
            type: 'text', 
            value: name, 
            oninput: (e) => setName(e.target.value) 
        })
    );
}
document.body.appendChild(h(App));

const [count, setCount] = signal(0);
const doubleCount = computed(() => count() * 2);
effect(() => {
	console.log(`Count: ${count()}, Double Count: ${doubleCount()}`);
});
setCount(5);
setCount(10);
