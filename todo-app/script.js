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
		return tag({ ...(props || {}), children });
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
			current.forEach((n) => n.remove());
			current = toNode(child());
			current.forEach((n) => parent.insertBefore(n, anchor));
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

const mount = (node, container) => container.appendChild(node);

// A little on-screen logger so you can SEE effects firing.
const [logLines, setLog] = signal([]);
function log(tag, msg) {
	setLog((lines) => [...lines.slice(-40), { tag, msg, t: new Date().toLocaleTimeString() }]);
}
mount(
	h("div", {}, () => (logLines().length === 0 ? h("div", {}, "reactivity log — interact above…") : logLines().map((l) => h("div", {}, h("span", { class: "tag" }, `[${l.tag}] `), `${l.t}  `, h("b", {}, l.msg))))),
	document.getElementById("log"),
);

/* Todo App using Nano Framework */
let nextId = 1;
function TodoApp() {
	const [todos, setTodos] = signal([]);
	const [draft, setDraft] = signal("");
	const remaining = computed(() => todos().filter((todo) => !todo.done).length);

	function addTodo() {
		const text = draft().trim();
		if (!text) return;
		setTodos((list) => [...list, { id: nextId++, text, done: false }]);
		setDraft("");
		log("Added todo:", text);
	}

	const toggleTodo = (id) => {
		setTodos((list) => {
			return list.map((todo) => {
				if (todo.id === id) {
					log(`Toggled todo id ${todo.id}:`, !todo.done ? "done" : "not done");
					return { ...todo, done: !todo.done };
				}
				return todo;
			});
		});
	};

	const removeTodo = (id) => {
		setTodos((list) => list.filter((todo) => todo.id !== id));
		log("Removed todo:", id);
	};

	return h(
		"div",
		{},
		h("h2", {}, "Todos"),
		h("p", { class: "hint" }, "The <ul> is a dynamic region: change the array and only that region rebuilds."),
		h(
			"div",
			{ class: "row" },
			h("input", {
				type: "text",
				placeholder: "What needs doing?",
				value: draft, // reactive value binding
				onInput: (e) => setDraft(e.target.value),
				onKeydown: (e) => {
					if (e.key === "Enter") addTodo();
				},
			}),
			h("button", { class: "primary", onClick: addTodo }, "Add"),
		),
		// Dynamic list: a function child re-runs whenever todos() changes.
		() =>
			todos().length === 0
				? h("p", { class: "empty" }, "Nothing left. Nice.")
				: h(
						"ul",
						{ class: "todos" },
						todos().map((todo) =>
							h("li", { class: todo.done ? "done" : "" }, h("input", { type: "checkbox", checked: todo.done, onChange: () => toggleTodo(todo.id) }), h("span", { class: "txt" }, todo.text), h("button", { class: "x", title: "delete", onClick: () => removeTodo(todo.id) }, "×")),
						),
					),
		h("p", { class: "derived" }, () => `${remaining()} remaining`),
	);
}

mount(h(TodoApp), document.getElementById("todo"));
