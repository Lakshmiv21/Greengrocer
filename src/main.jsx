import React, { useState, useEffect, useRef } from "react";
import ReactDOM from "react-dom/client";
import "./style.css";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged
} from "firebase/auth";

import { auth, db } from "./firebase";

import {
  collection,
  addDoc,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  runTransaction,
  updateDoc
} from "firebase/firestore";

// --------------------------------------------------
// GREEN GROCER STARTER PRODUCTS
// --------------------------------------------------

const starterProducts = [
  { id: "rice001", name: "Rice", category: "Grocery", price: 60, stock: 50, unit: "kg", minStock: 10 },
  { id: "atta001", name: "Aashirvaad Atta", category: "Flour & Grains", price: 240, stock: 35, unit: "packet", minStock: 10 },
  { id: "dal001", name: "Toor Dal", category: "Pulses", price: 165, stock: 28, unit: "kg", minStock: 10 },
  { id: "oil001", name: "Sunflower Oil", category: "Cooking Oil", price: 145, stock: 42, unit: "litre", minStock: 10 },
  { id: "salt001", name: "Tata Salt", category: "Essentials", price: 28, stock: 80, unit: "packet", minStock: 15 },
  { id: "milk001", name: "Amul Milk", category: "Dairy", price: 32, stock: 12, unit: "packet", minStock: 15 },
  { id: "biscuit001", name: "Parle-G Biscuits", category: "Snacks", price: 10, stock: 65, unit: "packet", minStock: 15 },
  { id: "coffee001", name: "Nescafe Coffee", category: "Tea & Coffee", price: 180, stock: 18, unit: "jar", minStock: 5 }
];

const menu = [
  ["Home", "⌂"], ["Sales", "🛒"], ["Stock", "▣"],
  ["Udhaar", "♧"], ["Suppliers", "🚚"],
  ["Reports", "▥"], ["Settings", "⚙"]
];

const languageCodes = {
  English: "en-IN",
  Kannada: "kn-IN",
  Hindi: "hi-IN",
  Telugu: "te-IN"
};

const todayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const numberWords = {
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20
};

function App() {
  const [page, setPage] = useState("welcome");
  const [active, setActive] = useState("Home");
  const [user, setUser] = useState(null);

  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  const [owner, setOwner] = useState("");
  const [shopName, setShopName] = useState("My Grocery Store");
  const [shopId, setShopId] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [language, setLanguage] = useState("English");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState("");
  const [form, setForm] = useState({});
  const [dark, setDark] = useState(false);
  const [busy, setBusy] = useState(false);

  // Voice assistant state
  const [listening, setListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState(
    "Hello! I'm ShopAI. You can speak naturally about your shop."
  );
  const [lastTranscript, setLastTranscript] = useState("");

  // Temporary bill/cart
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);

  const recognitionRef = useRef(null);
  const noticeTimer = useRef(null);

  const notify = (message) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 5000);
  };

  // --------------------------------------------------
  // FIREBASE AUTHENTICATION
  // --------------------------------------------------

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async currentUser => {
      setUser(currentUser);

      if (!currentUser) {
        setPage("welcome");
        setProducts([]);
        setSales([]);
        setCustomers([]);
        setSuppliers([]);
        setCart([]);
        setOwner("");
        return;
      }

      try {
        const profileRef = doc(db, "shops", currentUser.uid);
        let profile = await getDoc(profileRef);

        if (!profile.exists()) {
          await setDoc(profileRef, {
            owner: currentUser.displayName || "Shop Owner",
            shopName: "My Grocery Store",
            shopId: "",
            mobile: "",
            email: currentUser.email || "",
            language: "English",
            createdAt: new Date().toISOString()
          });
          profile = await getDoc(profileRef);
        }

        const data = profile.data();

        setOwner(data.owner || currentUser.displayName || "");
        setShopName(data.shopName || "My Grocery Store");
        setShopId(data.shopId || "");
        setMobile(data.mobile || "");
        setLanguage(data.language || "English");
        setActive("Home");
        setPage("dashboard");
      } catch (error) {
        console.error(error);
        notify("Could not load shop profile: " + error.message);
      }
    });

    return () => {
      unsubscribe();
      clearTimeout(noticeTimer.current);
      if (recognitionRef.current) recognitionRef.current.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  // --------------------------------------------------
  // FIRESTORE COLLECTIONS
  // --------------------------------------------------

  useEffect(() => {
    if (!user) return;

    const names = ["products", "sales", "customers", "suppliers"];
    const setters = [setProducts, setSales, setCustomers, setSuppliers];

    const unsubscribers = names.map((name, index) =>
      onSnapshot(
        collection(db, "shops", user.uid, name),
        async snapshot => {
          setters[index](
            snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
          );

          if (name === "products" && snapshot.empty) {
            try {
              await Promise.all(
                starterProducts.map(p =>
                  setDoc(
                    doc(db, "shops", user.uid, "products", p.id),
                    p
                  )
                )
              );
            } catch (error) {
              console.error(error);
              notify("Could not create starter products: " + error.message);
            }
          }
        },
        error => {
          console.error(error);
          notify(`Could not load ${name}: ${error.message}`);
        }
      )
    );

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [user]);

  // --------------------------------------------------
  // CALCULATIONS
  // --------------------------------------------------

  const filtered = products.filter(p =>
    `${p.name} ${p.category || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const totalStock = products.reduce(
    (sum, p) => sum + Number(p.stock || 0), 0
  );

  const lowStock = products.filter(
    p => Number(p.stock || 0) <= Number(p.minStock ?? 15)
  );

  const revenue = sales.reduce(
    (sum, s) => sum + Number(s.total || 0), 0
  );

  const todaySales = sales.filter(s => s.date === todayString());

  const todayRevenue = todaySales.reduce(
    (sum, s) => sum + Number(s.total || 0), 0
  );

  const cartTotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity, 0
  );

  // --------------------------------------------------
  // AUTHENTICATION FUNCTIONS
  // --------------------------------------------------

  async function register(e) {
    e.preventDefault();

    if (!owner.trim() || !email.trim() || !password ||
        !shopId.trim() || !mobile.trim()) {
      notify("Please complete all required fields.");
      return;
    }

    if (password.length < 6) {
      notify("Password must contain at least 6 characters.");
      return;
    }

    setBusy(true);

    try {
      const result = await createUserWithEmailAndPassword(
        auth, email.trim(), password
      );

      await updateProfile(result.user, {
        displayName: owner.trim()
      });

      await setDoc(doc(db, "shops", result.user.uid), {
        owner: owner.trim(),
        shopName: shopName.trim() || "My Grocery Store",
        shopId: shopId.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        language,
        createdAt: new Date().toISOString()
      });

      setPassword("");
      notify("Your GreenGrocer account was created successfully!");
    } catch (error) {
      notify("Signup error: " + error.message);
    } finally {
      setBusy(false);
    }
  }

  async function login(e) {
    e.preventDefault();
    setBusy(true);

    try {
      await signInWithEmailAndPassword(
        auth, loginEmail.trim(), loginPassword
      );
      setLoginPassword("");
      notify("Welcome back!");
    } catch (error) {
      notify(
        error.code === "auth/invalid-credential"
          ? "Incorrect email or password."
          : error.message
      );
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    const address = loginEmail.trim() ||
      window.prompt("Enter your registered email address:");

    if (!address) return notify("Enter your email address.");

    try {
      await sendPasswordResetEmail(auth, address);
      notify("Password reset link sent. Check your email.");
    } catch (error) {
      notify(error.message);
    }
  }

  async function logout() {
    try {
      if (recognitionRef.current) recognitionRef.current.stop();
      await signOut(auth);
      setCart([]);
      setPage("welcome");
      setActive("Home");
      notify("You have logged out.");
    } catch (error) {
      notify(error.message);
    }
  }

  // --------------------------------------------------
  // PRODUCT MANAGEMENT
  // --------------------------------------------------

  async function addProduct(e) {
    e.preventDefault();
    if (!user || !form.name || !form.price) return;

    try {
      await addDoc(collection(db, "shops", user.uid, "products"), {
        name: form.name.trim(),
        category: form.category || "General",
        price: Number(form.price),
        stock: Number(form.stock || 0),
        unit: form.unit || "piece",
        minStock: Number(form.minStock || 10)
      });

      setModal("");
      setForm({});
      notify("Product added successfully!");
    } catch (error) {
      notify(error.message);
    }
  }

  // --------------------------------------------------
  // ADD STOCK
  // This increases inventory. It does NOT create a sale.
  // --------------------------------------------------

  async function addStock(product, quantity) {
    if (!user) return false;

    const qty = Number(quantity);

    if (!Number.isFinite(qty) || qty <= 0) {
      speak("Please tell me a valid quantity.");
      return false;
    }

    try {
      const productRef = doc(
        db, "shops", user.uid, "products", product.id
      );

      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(productRef);

        if (!snapshot.exists()) throw new Error("Product not found.");

        const current = snapshot.data();

        transaction.update(productRef, {
          stock: Number(current.stock || 0) + qty
        });
      });

      speak(`${qty} ${product.unit || "units"} of ${product.name} added to stock successfully.`);
      return true;
    } catch (error) {
      speak("I could not update the stock. " + error.message);
      return false;
    }
  }

  // --------------------------------------------------
  // ADD ITEM TO TEMPORARY BILL
  // Stock is NOT reduced until checkout.
  // --------------------------------------------------

  function addToBill(product, quantity) {
    const qty = Number(quantity);

    if (!Number.isFinite(qty) || qty <= 0) {
      speak("Please tell me a valid quantity.");
      return;
    }

    const existing = cart.find(item => item.id === product.id);

    const alreadyInCart = existing ? existing.quantity : 0;

    if (alreadyInCart + qty > Number(product.stock || 0)) {
      speak(`You have only ${product.stock} ${product.unit || "units"} of ${product.name} in stock.`);
      return;
    }

    setCart(previous => {
      const found = previous.find(item => item.id === product.id);

      if (found) {
        return previous.map(item =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + qty }
            : item
        );
      }

      return [
        ...previous,
        {
          id: product.id,
          name: product.name,
          price: Number(product.price),
          quantity: qty,
          unit: product.unit || "piece"
        }
      ];
    });

    const total = (alreadyInCart + qty) * Number(product.price);

    speak(
      `Added ${qty} ${product.unit || "units"} of ${product.name} to your bill. The total for this product is ${total} rupees.`
    );

    setCartOpen(true);
  }

  // --------------------------------------------------
  // CHANGE CART QUANTITY
  // --------------------------------------------------

  function changeCartQuantity(productId, change) {
    setCart(previous =>
      previous
        .map(item =>
          item.id === productId
            ? { ...item, quantity: item.quantity + change }
            : item
        )
        .filter(item => item.quantity > 0)
    );
  }

  // --------------------------------------------------
  // CHECKOUT
  // One completed bill = one sale document.
  // --------------------------------------------------

  async function checkout() {
    if (!user || cart.length === 0) {
      notify("Your bill is empty.");
      return;
    }

    try {
      const saleRef = doc(
        collection(db, "shops", user.uid, "sales")
      );

      const productRefs = cart.map(item =>
        doc(db, "shops", user.uid, "products", item.id)
      );

      const itemsToSell = [...cart];
      const total = itemsToSell.reduce(
        (sum, item) => sum + item.price * item.quantity, 0
      );

      await runTransaction(db, async transaction => {
        const snapshots = [];

        for (const ref of productRefs) {
          snapshots.push(await transaction.get(ref));
        }

        snapshots.forEach((snapshot, index) => {
          if (!snapshot.exists()) {
            throw new Error("A product in your bill no longer exists.");
          }

          const current = snapshot.data();
          const quantity = itemsToSell[index].quantity;

          if (Number(current.stock || 0) < quantity) {
            throw new Error(
              `Not enough stock for ${current.name}. Available: ${current.stock}.`
            );
          }
        });

        snapshots.forEach((snapshot, index) => {
          const current = snapshot.data();

          transaction.update(productRefs[index], {
            stock: Number(current.stock || 0) - itemsToSell[index].quantity
          });
        });

        transaction.set(saleRef, {
          items: itemsToSell,
          total,
          date: todayString(),
          createdAt: new Date().toISOString(),
          paymentStatus: "Paid"
        });
      });

      setCart([]);
      setCartOpen(false);
      setActive("Sales");
      speak(`Payment recorded successfully. Your total bill is ${total} rupees. Thank you!`);
      notify("Bill completed and stock updated!");
    } catch (error) {
      speak("I could not complete the bill. " + error.message);
      notify(error.message);
    }
  }

  // --------------------------------------------------
  // CUSTOMER AND SUPPLIER MANAGEMENT
  // --------------------------------------------------

  async function saveCustomer(e) {
    e.preventDefault();
    if (!user) return;

    try {
      await addDoc(collection(db, "shops", user.uid, "customers"), {
        name: form.name,
        phone: form.phone || "",
        credit: Number(form.credit || 0),
        createdAt: new Date().toISOString()
      });

      setForm({});
      setModal("");
      notify("Customer added successfully!");
    } catch (error) {
      notify(error.message);
    }
  }

  async function saveSupplier(e) {
    e.preventDefault();
    if (!user) return;

    try {
      await addDoc(collection(db, "shops", user.uid, "suppliers"), {
        name: form.name,
        company: form.company || "",
        phone: form.phone || "",
        createdAt: new Date().toISOString()
      });

      setForm({});
      setModal("");
      notify("Supplier added successfully!");
    } catch (error) {
      notify(error.message);
    }
  }

  async function saveSettings() {
    if (!user) return;

    try {
      await updateDoc(doc(db, "shops", user.uid), {
        shopName, owner, shopId, mobile, language
      });
      notify("Settings saved successfully!");
    } catch (error) {
      notify(error.message);
    }
  }

  // --------------------------------------------------
  // SHOPAI VOICE ENGINE
  // --------------------------------------------------

  function speak(message) {
    setVoiceMessage(message);

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();

      const speech = new SpeechSynthesisUtterance(message);
      speech.lang = languageCodes[language] || "en-IN";
      speech.rate = 0.95;
      speech.pitch = 1;

      window.speechSynthesis.speak(speech);
    }
  }

  function normalizeText(text) {
    return text
      .toLowerCase()
      .replace(/[.,!?।]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function extractQuantity(text) {
    const normalized = normalizeText(text);

    const digitMatch = normalized.match(/\d+(?:\.\d+)?/);
    if (digitMatch) return Number(digitMatch[0]);

    const words = normalized.split(" ");

    for (const word of words) {
      if (numberWords[word]) return numberWords[word];
    }

    return null;
  }

  function findProduct(command) {
    const normalized = normalizeText(command);

    // Prefer the longest matching product name.
    return [...products]
      .sort((a, b) => b.name.length - a.name.length)
      .find(product =>
        normalized.includes(normalizeText(product.name))
      );
  }

  function isAny(text, phrases) {
    return phrases.some(phrase => text.includes(phrase));
  }

  async function processVoiceCommand(originalText) {
    const command = normalizeText(originalText);

    setLastTranscript(originalText);

    if (!command) {
      speak("I didn't hear anything. Please try again.");
      return;
    }

    // ----------------------------------------------
    // GREETINGS
    // ----------------------------------------------

    if (isAny(command, [
      "hello", "hi", "hey", "ನಮಸ್ಕಾರ", "ಹಲೋ",
      "नमस्ते", "हेलो", "నమస్కారం", "హలో"
    ])) {
      speak(`Hello ${owner || "there"}! I'm ready to help you manage your shop.`);
      return;
    }

    // ----------------------------------------------
    // COMPLETE BILL
    // ----------------------------------------------

    if (isAny(command, [
      "complete bill", "checkout", "finish bill",
      "pay bill", "complete the sale",
      "ಬಿಲ್ ಮುಗಿಸು", "ಬಿಲ್ ಪೂರ್ಣಗೊಳಿಸು",
      "बिल पूरा करो", "बिल खत्म करो",
      "బిల్లు పూర్తి చేయి"
    ])) {
      if (!cart.length) {
        speak("Your bill is empty. Add some products first.");
      } else {
        speak(`Your bill total is ${cartTotal} rupees. Completing your bill now.`);
        await checkout();
      }
      return;
    }

    // ----------------------------------------------
    // REMOVE OR CLEAR BILL
    // ----------------------------------------------

    if (isAny(command, [
      "clear bill", "empty bill", "cancel bill",
      "ಬಿಲ್ ಅಳಿಸು", "बिल हटाओ", "బిల్లు తీసివేయి"
    ])) {
      setCart([]);
      speak("Your bill has been cleared.");
      return;
    }

    // ----------------------------------------------
    // BILL TOTAL
    // ----------------------------------------------

    if (isAny(command, [
      "bill total", "total bill", "how much is my bill",
      "what is my bill", "bill amount",
      "ನನ್ನ ಬಿಲ್ ಎಷ್ಟು", "ಒಟ್ಟು ಬಿಲ್",
      "मेरा बिल कितना", "कुल बिल",
      "నా బిల్లు ఎంత", "మొత్తం బిల్లు"
    ])) {
      speak(
        cart.length
          ? `Your current bill total is ${cartTotal} rupees.`
          : "Your bill is currently empty."
      );
      return;
    }

    // ----------------------------------------------
    // LOW STOCK
    // ----------------------------------------------

    if (isAny(command, [
      "low stock", "stock alert", "running low",
      "ಕಡಿಮೆ ಸ್ಟಾಕ್", "ಸ್ಟಾಕ್ ಕಡಿಮೆ",
      "कम स्टॉक", "स्टॉक कम",
      "తక్కువ స్టాక్"
    ])) {
      speak(
        lowStock.length
          ? `${lowStock.length} products are running low: ${lowStock.map(p => p.name).join(", ")}.`
          : "All your products have sufficient stock."
      );
      return;
    }

    // ----------------------------------------------
    // TODAY'S SALES
    // ----------------------------------------------

    if (
      isAny(command, [
        "today", "ಇಂದು", "आज", "ఈరోజు"
      ]) &&
      isAny(command, [
        "sale", "sales", "sold", "ಮಾರಾಟ",
        "बिक्री", "అమ్మకాలు"
      ])
    ) {
      speak(
        `Today's recorded sales are ${todayRevenue} rupees across ${todaySales.length} transactions.`
      );
      return;
    }

    // ----------------------------------------------
    // TOTAL SALES
    // ----------------------------------------------

    if (isAny(command, [
      "total sales", "overall sales", "total revenue",
      "ಒಟ್ಟು ಮಾರಾಟ", "कुल बिक्री", "మొత్తం అమ్మకాలు"
    ])) {
      speak(`Your total recorded sales are ${revenue} rupees.`);
      return;
    }

    // ----------------------------------------------
    // PRODUCT COMMANDS
    // ----------------------------------------------

    const product = findProduct(command);

    if (product) {
      const quantity = extractQuantity(command);

      // ADD STOCK: "add 5 kg rice to stock"
      const stockIntent = isAny(command, [
        "to stock", "in stock", "add stock",
        "restock", "stock increase", "increase stock",
        "ಸ್ಟಾಕ್‌ಗೆ", "ಸ್ಟಾಕ್ ಗೆ", "ಸ್ಟಾಕ್ ಸೇರಿಸು",
        "स्टॉक में", "स्टॉक बढ़ाओ",
        "స్టాక్ పెంచు", "స్టాక్ లో"
      ]);

      // ADD TO BILL: "add 5 kg rice to my bill"
      const billIntent = isAny(command, [
        "to my bill", "to bill", "in my bill",
        "add to bill", "my cart",
        "ನನ್ನ ಬಿಲ್", "ಬಿಲ್‌ಗೆ", "ಬಿಲ್ ಗೆ",
        "मेरे बिल", "बिल में",
        "నా బిల్లు", "బిల్లులో"
      ]);

      // QUANTITY SOLD
      const soldIntent = isAny(command, [
        "sold today", "how much sold", "quantity sold",
        "ಎಷ್ಟು ಮಾರಾಟ", "आज कितना बिका",
        "ఎంత అమ్మారు"
      ]);

      // STOCK QUESTION
      const stockQuestion = isAny(command, [
        "in stock", "available", "how much stock",
        "stock of", "stock quantity",
        "ಸ್ಟಾಕ್ ಎಷ್ಟು", "ಎಷ್ಟು ಇದೆ",
        "कितना स्टॉक", "कितना बचा",
        "ఎంత స్టాక్", "ఎంత ఉంది"
      ]);

      // ADD STOCK ACTION
      if (stockIntent) {
        if (!quantity) {
          speak(`How many ${product.unit || "units"} of ${product.name} should I add to stock?`);
          return;
        }

        await addStock(product, quantity);
        return;
      }

      // ADD TO BILL ACTION
      if (billIntent) {
        if (!quantity) {
          speak(`How many ${product.unit || "units"} of ${product.name} should I add to your bill?`);
          return;
        }

        addToBill(product, quantity);
        return;
      }

      // SOLD QUANTITY QUERY
      if (soldIntent) {
        const soldQuantity = sales.reduce((sum, sale) => {
          if (sale.date !== todayString()) return sum;

          // Supports both older single-product sales
          // and newer multi-product bills.
          if (sale.productId === product.id) {
            return sum + Number(sale.quantity || 0);
          }

          if (Array.isArray(sale.items)) {
            return sum + sale.items
              .filter(item => item.id === product.id)
              .reduce((n, item) => n + Number(item.quantity || 0), 0);
          }

          return sum;
        }, 0);

        speak(`Today you sold ${soldQuantity} ${product.unit || "units"} of ${product.name}.`);
        return;
      }

      // STOCK QUERY
      if (stockQuestion || command.includes(product.name.toLowerCase())) {
        speak(
          `${product.name} has ${product.stock} ${product.unit || "units"} available. The price is ${product.price} rupees per ${product.unit || "unit"}.`
        );
        return;
      }
    }

    // ----------------------------------------------
    // TOTAL PRODUCT COUNT
    // ----------------------------------------------

    if (isAny(command, [
      "how many products", "total products",
      "product count", "ಎಷ್ಟು ಉತ್ಪನ್ನ",
      "कितने प्रोडक्ट", "ఎన్ని ఉత్పత్తులు"
    ])) {
      speak(`You have ${products.length} products in your shop.`);
      return;
    }

    // ----------------------------------------------
    // CART SUMMARY
    // ----------------------------------------------

    if (isAny(command, [
      "show my bill", "read my bill", "what is in my bill",
      "ನನ್ನ ಬಿಲ್ ತೋರಿಸು", "मेरा बिल दिखाओ",
      "నా బిల్లు చూపించు"
    ])) {
      if (!cart.length) {
        speak("Your bill is empty.");
      } else {
        const details = cart.map(
          item => `${item.quantity} ${item.unit} ${item.name}`
        ).join(", ");

        speak(`Your bill contains ${details}. The total is ${cartTotal} rupees.`);
        setCartOpen(true);
      }
      return;
    }

    // ----------------------------------------------
    // FALLBACK
    // ----------------------------------------------

    speak(
      "I heard you, but I couldn't understand that command yet. You can ask about stock, today's sales, low stock, or add a product to your bill."
    );
  }

  // --------------------------------------------------
  // START MICROPHONE
  // --------------------------------------------------

  function startListening() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      speak("Voice recognition is not supported in this browser. Please use Google Chrome.");
      return;
    }

    if (listening) return;

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    const recognition = new SpeechRecognition();

    recognition.lang = languageCodes[language] || "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      setListening(true);
      setVoiceMessage("I'm listening. Tell me what you need.");
    };

    recognition.onend = () => setListening(false);

    recognition.onerror = event => {
      setListening(false);

      const message = event.error === "not-allowed"
        ? "Please allow microphone access in your browser."
        : "I couldn't hear that clearly. Please try again.";

      setVoiceMessage(message);
    };

    recognition.onresult = async event => {
      const transcript = event.results[0][0].transcript;
      setLastTranscript(transcript);
      setVoiceMessage(`You said: "${transcript}"`);
      await processVoiceCommand(transcript);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (error) {
      setListening(false);
      notify("Could not start microphone: " + error.message);
    }
  }

  // --------------------------------------------------
  // NAVIGATION AND FORM HELPERS
  // --------------------------------------------------

  const go = item => {
    setActive(item);
    setPage("dashboard");
    setSearch("");
  };

  const field = (key, placeholder, type = "text", required = true) => (
    <input
      type={type}
      placeholder={placeholder}
      required={required}
      value={form[key] ?? ""}
      onChange={e => setForm({ ...form, [key]: e.target.value })}
    />
  );

  // --------------------------------------------------
  // BRAND
  // --------------------------------------------------

  function Brand() {
    return (
      <div className="brand">
        <div className="brand-icon">🏪</div>
        <h2>Green<span>Grocer</span></h2>
        <small>Every Shop Deserves Intelligence</small>
      </div>
    );
  }

  // --------------------------------------------------
  // HEADER
  // --------------------------------------------------

  function Header() {
    return (
      <header className="topbar">
        <div className="welcome-text">
          <span className="eyebrow">YOUR SMART SHOP ASSISTANT</span>
          <h2>Hello, <span>{owner || user?.displayName || "Shop Owner"}</span>! 👋</h2>
          <p>Manage your shop smarter with GreenGrocer.</p>
        </div>

        <div className="top-actions">
          <input
            className="global-search"
            placeholder="⌕ Search products..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <button className="round-btn" onClick={() => notify("You're all caught up!")}>♧</button>
          <button className="round-btn" onClick={() => go("Settings")}>♙</button>
        </div>
      </header>
    );
  }

  // --------------------------------------------------
  // SIDEBAR
  // --------------------------------------------------

  function Sidebar() {
    return (
      <aside className="sidebar">
        <Brand />
        <div className="side-label">WORKSPACE</div>

        <nav>
          {menu.map(([name, icon]) => (
            <button
              key={name}
              className={`nav-item ${active === name ? "selected" : ""}`}
              onClick={() => go(name)}
            >
              <span>{icon}</span>{name}
              {name === "Stock" && lowStock.length > 0 &&
                <small className="nav-count">{lowStock.length}</small>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="shop-card">
            <span>🌿</span>
            <div>
              <b>{shopName}</b>
              <small>Smart shop account</small>
            </div>
          </div>
          <button className="logout-btn" onClick={logout}>↪ Logout</button>
        </div>
      </aside>
    );
  }

  // --------------------------------------------------
  // STAT CARD
  // --------------------------------------------------

  function Stat({ icon, label, value, note, color }) {
    return (
      <div className="stat-card">
        <div className={`stat-icon ${color}`}>{icon}</div>
        <div>
          <p>{label}</p>
          <h2>{value}</h2>
          <small>{note}</small>
        </div>
      </div>
    );
  }

  // --------------------------------------------------
  // SHOPAI VOICE ASSISTANT UI
  // --------------------------------------------------

  function VoiceAssistant() {
    return (
      <section className="panel voice-panel">
        <div className="panel-title">
          <div>
            <h3>🎙️ ShopAI Voice Assistant</h3>
            <p>Your voice-powered shop assistant.</p>
          </div>
          <span className="alert-pill">SHOPAI</span>
        </div>

        <div className="voice-content">
          <button
            className="primary-btn voice-button"
            onClick={startListening}
            disabled={listening}
          >
            {listening ? "🎙️ Listening..." : "🎤 Tap to Speak"}
          </button>

          <p className="voice-message">{voiceMessage}</p>

          {lastTranscript && (
            <small>You said: {lastTranscript}</small>
          )}

          <div className="voice-examples">
            <p><b>Try saying:</b></p>
            <span>"Add 5 kg rice to stock."</span>
            <span>"Add 2 kg rice to my bill."</span>
            <span>"How much is my bill?"</span>
            <span>"What are today's sales?"</span>
            <span>"How much rice is in stock?"</span>
            <span>"Complete the bill."</span>
          </div>

          <label>Voice language</label>
          <select
            value={language}
            onChange={e => {
              setLanguage(e.target.value);
              setVoiceMessage(`Voice language changed to ${e.target.value}.`);
            }}
          >
            <option>English</option>
            <option>Kannada</option>
            <option>Hindi</option>
            <option>Telugu</option>
          </select>

          <p className="voice-hint">
            Select the language you will speak before tapping the microphone.
          </p>
        </div>
      </section>
    );
  }

  // --------------------------------------------------
  // BILL PANEL
  // --------------------------------------------------

  function BillPanel() {
    return (
      <section className="panel">
        <div className="panel-title">
          <div>
            <h3>🧾 Current Bill</h3>
            <p>Items added to your current bill.</p>
          </div>
          <span className="alert-pill">{cart.length} items</span>
        </div>

        {cart.length === 0 ? (
          <div className="empty-state">
            <p>Your bill is empty. Add products using ShopAI or Sales.</p>
          </div>
        ) : (
          <>
            {cart.map(item => (
              <div className="alert-row" key={item.id}>
                <span>📦</span>
                <div>
                  <b>{item.name}</b>
                  <small>
                    ₹{item.price} × {item.quantity} {item.unit}
                  </small>
                </div>
                <strong>₹{item.price * item.quantity}</strong>
                <button
                  className="mini-btn"
                  onClick={() => changeCartQuantity(item.id, -1)}
                >−</button>
                <button
                  className="mini-btn"
                  onClick={() => changeCartQuantity(item.id, 1)}
                >＋</button>
              </div>
            ))}

            <div className="section-heading">
              <h3>Bill Total: ₹{cartTotal.toLocaleString("en-IN")}</h3>
              <button className="primary-btn" onClick={checkout}>
                Complete Bill
              </button>
            </div>

            <button
              className="secondary-btn"
              onClick={() => {
                setCart([]);
                notify("Bill cleared.");
              }}
            >
              Clear Bill
            </button>
          </>
        )}
      </section>
    );
  }

  // --------------------------------------------------
  // PRODUCT TABLE
  // --------------------------------------------------

  function ProductTable({ stockMode = false }) {
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>PRODUCT</th>
              <th>CATEGORY</th>
              <th>PRICE</th>
              <th>STOCK</th>
              <th>STATUS</th>
              {!stockMode && <th>ACTION</th>}
            </tr>
          </thead>

          <tbody>
            {filtered.map(p => (
              <tr key={p.id}>
                <td><b>{p.name}</b></td>
                <td>{p.category}</td>
                <td>₹{p.price}</td>
                <td>{p.stock} {p.unit || ""}</td>
                <td>
                  <span className={
                    Number(p.stock) <= Number(p.minStock ?? 15)
                      ? "warning-status" : "status"
                  }>
                    {Number(p.stock) <= Number(p.minStock ?? 15)
                      ? "Low stock" : "In stock"}
                  </span>
                </td>
                {!stockMode && (
                  <td>
                    <button
                      className="mini-btn"
                      onClick={() => addToBill(p, 1)}
                    >
                      ＋ Add to Bill
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {filtered.length === 0 &&
          <div className="empty-state">No matching products found.</div>}
      </div>
    );
  }

  // --------------------------------------------------
  // DASHBOARD HOME
  // --------------------------------------------------

  function DashboardHome() {
    return (
      <>
        <div className="section-heading">
          <div>
            <h2>Your shop at a glance</h2>
            <p>Here's what's happening in your store today.</p>
          </div>
          <button className="primary-btn" onClick={() => go("Sales")}>＋ New Sale</button>
        </div>

        <div className="stats-grid">
          <Stat icon="₹" label="Today's Sales" value={`₹${todayRevenue.toLocaleString("en-IN")}`} note="Today's recorded sales" color="green" />
          <Stat icon="📦" label="Total Products" value={products.length} note="Products in catalogue" color="pink" />
          <Stat icon="▤" label="Stock Units" value={totalStock} note="Available units" color="yellow" />
          <Stat icon="⚠" label="Low Stock Items" value={lowStock.length} note="Need restocking" color="red" />
        </div>

        <div className="home-grid">
          <section className="panel">
            <div className="panel-title">
              <div>
                <h3>Quick Actions</h3>
                <p>Everything you need, in one place.</p>
              </div>
              ✨
            </div>

            <div className="quick-grid">
              {[
                ["🛒", "Sales", "Record daily sales", "Sales", "green"],
                ["📦", "Stock", "Manage inventory", "Stock", "pink"],
                ["👥", "Udhaar", "Customer credit", "Udhaar", "green"],
                ["🚚", "Suppliers", "Manage purchases", "Suppliers", "pink"],
                ["📊", "Reports", "View performance", "Reports", "green"],
                ["⚙", "Settings", "Shop preferences", "Settings", "pink"]
              ].map(([icon, title, desc, target, color]) => (
                <button className="quick-card" key={title} onClick={() => go(target)}>
                  <span className={`quick-icon ${color}`}>{icon}</span>
                  <b>{title}</b>
                  <small>{desc}</small>
                  <span className="quick-arrow">↗</span>
                </button>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-title">
              <div>
                <h3>Low Stock Alert</h3>
                <p>Items that need attention.</p>
              </div>
              <span className="alert-pill">{lowStock.length} alerts</span>
            </div>

            {lowStock.length === 0
              ? <div className="empty-state">🌿<p>All products are sufficiently stocked!</p></div>
              : lowStock.map(p => (
                <div className="alert-row" key={p.id}>
                  <span>📦</span>
                  <div><b>{p.name}</b><small>{p.category}</small></div>
                  <strong>{p.stock} left</strong>
                </div>
              ))}

            <button className="text-btn" onClick={() => go("Stock")}>View all stock →</button>
          </section>
        </div>

        <VoiceAssistant />
        <BillPanel />

        <section className="panel recent-panel">
          <div className="panel-title">
            <div>
              <h3>Recent Sales</h3>
              <p>Your latest recorded transactions.</p>
            </div>
            <button className="text-btn" onClick={() => go("Sales")}>View all →</button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>PRODUCT / BILL</th><th>QUANTITY</th><th>DATE</th><th>AMOUNT</th></tr>
              </thead>
              <tbody>
                {sales.slice(-5).reverse().map(s => (
                  <tr key={s.id}>
                    <td>{s.name || (s.items || []).map(i => i.name).join(", ")}</td>
                    <td>{s.quantity || (s.items || []).reduce((n, i) => n + i.quantity, 0)}</td>
                    <td>{s.date}</td>
                    <td>₹{s.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {sales.length === 0 &&
            <div className="empty-state">🛒<p>No sales recorded yet. Start with your first sale!</p></div>}
        </section>
      </>
    );
  }

  // --------------------------------------------------
  // MAIN CONTENT PAGES
  // --------------------------------------------------

  function Content() {
    if (active === "Home") return <DashboardHome />;

    if (active === "Sales") {
      return (
        <>
          <div className="section-heading">
            <div><h2>Sales Management</h2><p>Record and manage your daily sales.</p></div>
            <span className="summary-pill">Total: ₹{revenue}</span>
          </div>

          <div className="stats-grid">
            <Stat icon="₹" label="Today's Revenue" value={`₹${todayRevenue}`} note="Today's sales" color="green" />
            <Stat icon="🛒" label="Transactions" value={todaySales.length} note="Today's transactions" color="pink" />
          </div>

          <section className="panel">
            <div className="panel-title">
              <div><h3>Choose a Product</h3><p>Select a product to add it to your bill.</p></div>
            </div>
            <ProductTable />
          </section>

          <BillPanel />
        </>
      );
    }

    if (active === "Stock") {
      return (
        <>
          <div className="section-heading">
            <div><h2>Inventory & Stock</h2><p>Keep track of every product in your shop.</p></div>
            <button className="primary-btn" onClick={() => { setForm({}); setModal("product"); }}>＋ Add Product</button>
          </div>

          <div className="stats-grid">
            <Stat icon="📦" label="Products" value={products.length} note="Total product types" color="green" />
            <Stat icon="▤" label="Total Units" value={totalStock} note="Available units" color="pink" />
            <Stat icon="⚠" label="Low Stock" value={lowStock.length} note="Need restocking" color="red" />
          </div>

          <section className="panel">
            <div className="panel-title">
              <div><h3>Product Inventory</h3><p>Search and monitor your stock.</p></div>
            </div>
            <ProductTable stockMode />
          </section>
        </>
      );
    }

    if (active === "Udhaar") {
      return (
        <>
          <div className="section-heading">
            <div><h2>Customer Udhaar</h2><p>Manage customer credit and pending payments.</p></div>
            <button className="primary-btn" onClick={() => { setForm({}); setModal("customer"); }}>＋ Add Customer</button>
          </div>

          <section className="panel">
            <div className="panel-title">
              <div><h3>Customer Records</h3><p>Keep your customer details organized.</p></div>
            </div>

            {customers.length === 0
              ? <div className="empty-state">👥<p>No customer records yet. Add your first customer.</p></div>
              : customers.map(c => (
                <div className="alert-row" key={c.id}>
                  <span>👤</span>
                  <div><b>{c.name}</b><small>{c.phone}</small></div>
                  <strong>₹{c.credit || 0}</strong>
                </div>
              ))}
          </section>
        </>
      );
    }

    if (active === "Suppliers") {
      return (
        <>
          <div className="section-heading">
            <div><h2>Supplier Management</h2><p>Organize suppliers and purchase records.</p></div>
            <button className="primary-btn" onClick={() => { setForm({}); setModal("supplier"); }}>＋ Add Supplier</button>
          </div>

          <section className="panel">
            <div className="panel-title">
              <div><h3>Your Suppliers</h3><p>All supplier contacts in one place.</p></div>
            </div>

            {suppliers.length === 0
              ? <div className="empty-state">🚚<p>No suppliers added yet.</p></div>
              : suppliers.map(s => (
                <div className="alert-row" key={s.id}>
                  <span>🚚</span>
                  <div><b>{s.name}</b><small>{s.phone} · {s.company || "Supplier"}</small></div>
                </div>
              ))}
          </section>
        </>
      );
    }

    if (active === "Reports") {
      return (
        <>
          <div className="section-heading">
            <div><h2>Business Reports</h2><p>Understand your shop's performance.</p></div>
          </div>

          <div className="stats-grid">
            <Stat icon="₹" label="Total Sales" value={`₹${revenue}`} note="Recorded revenue" color="green" />
            <Stat icon="🛒" label="Sales Count" value={sales.length} note="Total transactions" color="pink" />
            <Stat icon="📦" label="Products" value={products.length} note="In catalogue" color="yellow" />
            <Stat icon="👥" label="Customers" value={customers.length} note="Customer records" color="green" />
          </div>

          <section className="panel">
            <h3>Sales History</h3>
            {sales.length === 0
              ? <div className="empty-state">📊<p>Your sales report will appear here.</p></div>
              : sales.slice().reverse().map(s => (
                <div className="alert-row" key={s.id}>
                  <span>🛒</span>
                  <div>
                    <b>{s.name || (s.items || []).map(i => i.name).join(", ")}</b>
                    <small>{s.date}</small>
                  </div>
                  <strong>₹{s.total}</strong>
                </div>
              ))}
          </section>
        </>
      );
    }

    return (
      <>
        <div className="section-heading">
          <div><h2>Shop Settings</h2><p>Personalize your GreenGrocer workspace.</p></div>
        </div>

        <section className="panel settings-panel">
          <h3>Shop Information</h3>

          <label>Shop Name</label>
          <input value={shopName} onChange={e => setShopName(e.target.value)} />

          <label>Owner Name</label>
          <input value={owner} onChange={e => setOwner(e.target.value)} />

          <label>Shop / User ID</label>
          <input value={shopId} onChange={e => setShopId(e.target.value)} />

          <label>Mobile Number</label>
          <input value={mobile} onChange={e => setMobile(e.target.value)} />

          <label>Preferred Language</label>
          <select value={language} onChange={e => setLanguage(e.target.value)}>
            <option>English</option>
            <option>Kannada</option>
            <option>Hindi</option>
            <option>Telugu</option>
          </select>

          <label>Appearance</label>
          <button className="secondary-btn" onClick={() => setDark(!dark)}>
            {dark ? "☀ Light Mode" : "☾ Dark Mode"}
          </button>

          <button className="primary-btn save-btn" onClick={saveSettings}>Save Changes</button>
        </section>
      </>
    );
  }

  // --------------------------------------------------
  // WELCOME PAGE
  // --------------------------------------------------

  if (page === "welcome" && !user) {
    return (
      <div className="public-page">
        <nav className="public-nav">
          <Brand />
          <button className="language-btn" onClick={() => setPage("login")}>Login</button>
        </nav>

        <main className="hero">
          <div className="hero-copy">
            <span className="eyebrow">YOUR SHOP. YOUR SUCCESS. OUR INTELLIGENCE.</span>
            <h1>Manage Your Shop<br />Smarter, Easier, <span>by Voice.</span></h1>
            <p>An intelligent shop management platform for grocery stores and everyday retailers. Manage sales, inventory, customers and more — all in one place.</p>

            <div className="hero-buttons">
              <button className="primary-btn big-btn" onClick={() => setPage("signup")}>Get Started <span>→</span></button>
              <button className="secondary-btn big-btn" onClick={() => setPage("explore")}>Explore GreenGrocer ↗</button>
            </div>

            <div className="hero-trust">
              <span>✓ Easy to use</span>
              <span>✓ Smart inventory</span>
              <span>✓ Voice assistant</span>
            </div>
          </div>

          <div className="hero-art">
            <div className="art-circle"></div>
            <div className="store-illustration">
              <div className="store-roof">🌿</div>
              <div className="awning"><i/><i/><i/><i/><i/><i/></div>
              <div className="store-window">
                <div className="shelf">🥫 🧃 🥛 🛍️</div>
                <div className="shelf">🍪 🍚 🧴 🥤</div>
                <div className="store-door">OPEN</div>
              </div>
              <div className="store-base">GREEN GROCER</div>
            </div>

            <div className="floating-card float-one">🎙️ <b>ShopAI Assistant</b><small>Talk to your shop</small></div>
            <div className="floating-card float-two">🛒 <b>Easy Sales</b><small>Record every sale</small></div>
            <div className="floating-leaf">🌿</div>
          </div>
        </main>

        <div className="public-bottom">
          <span>🌱 Smart business starts here.</span>
          <span>Made for everyday retailers.</span>
        </div>
      </div>
    );
  }

  // --------------------------------------------------
  // LOGIN PAGE
  // --------------------------------------------------

  if (page === "login" && !user) {
    return (
      <div className="public-page form-page">
        <button className="back-btn" onClick={() => setPage("welcome")}>← Back</button>

        <div className="signup-card">
          <Brand />
          <span className="eyebrow">WELCOME BACK</span>
          <h1>Login to GreenGrocer</h1>
          <p>Manage your grocery shop smarter.</p>

          <form onSubmit={login}>
            <input
              type="email"
              placeholder="Email Address"
              value={loginEmail}
              onChange={e => setLoginEmail(e.target.value)}
              required
            />

            <input
              type="password"
              placeholder="Password"
              value={loginPassword}
              onChange={e => setLoginPassword(e.target.value)}
              required
            />

            <button type="button" className="text-btn" onClick={resetPassword}>
              Forgot Password?
            </button>

            <button className="primary-btn submit-btn" disabled={busy}>
              {busy ? "Please wait..." : "Login →"}
            </button>
          </form>

          <button className="secondary-btn" onClick={() => setPage("signup")}>
            Create Account
          </button>
        </div>
        {notice && <div className="toast">{notice}</div>}
      </div>
    );
  }

  // --------------------------------------------------
  // SIGNUP PAGE
  // --------------------------------------------------

  if (page === "signup" && !user) {
    return (
      <div className="public-page form-page">
        <button className="back-btn" onClick={() => setPage("welcome")}>← Back</button>

        <div className="signup-card">
          <Brand />
          <span className="eyebrow">LET'S GET STARTED</span>
          <h1>Create Your Shop Account</h1>
          <p>Set up your shop and make everyday management easier.</p>

          <form onSubmit={register}>
            <input
              placeholder="Your Full Name *"
              value={owner}
              onChange={e => setOwner(e.target.value)}
              required
            />

            <input
              type="email"
              placeholder="Email Address *"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />

            <input
              type="password"
              placeholder="Create Password (minimum 6 characters) *"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
            />

            <input
              placeholder="Shop / User ID *"
              value={shopId}
              onChange={e => setShopId(e.target.value)}
              required
            />

            <input
              placeholder="Mobile Number *"
              type="tel"
              value={mobile}
              onChange={e => setMobile(e.target.value)}
              required
            />

            <input
              placeholder="Shop Name"
              value={shopName}
              onChange={e => setShopName(e.target.value)}
            />

            <button className="primary-btn submit-btn" disabled={busy}>
              {busy ? "Creating account..." : "Get Started →"}
            </button>
          </form>

          <p>Already have an account?</p>
          <button className="text-btn" onClick={() => setPage("login")}>Login here</button>
        </div>
        {notice && <div className="toast">{notice}</div>}
      </div>
    );
  }

  // --------------------------------------------------
  // EXPLORE PAGE
  // --------------------------------------------------

  if (page === "explore" && !user) {
    return (
      <div className="public-page explore-page">
        <button className="back-btn" onClick={() => setPage("welcome")}>← Back</button>

        <div className="explore-heading">
          <span className="eyebrow">DISCOVER THE POSSIBILITIES</span>
          <h1>Explore <span>GreenGrocer</span></h1>
          <p>Everything your shop needs to run smarter, faster and more effortlessly.</p>
        </div>

        <div className="feature-grid">
          {[
            ["🛒", "Smart Sales Recording", "Record daily sales quickly and easily."],
            ["🧮", "Automatic Calculations", "Calculate sales and totals instantly."],
            ["📅", "Sales History", "Keep track of previous transactions."],
            ["📦", "Stock Tracking", "Monitor inventory and low-stock products."],
            ["🎙️", "ShopAI Assistant", "Manage your shop with voice commands."],
            ["👥", "Customer Udhaar", "Track customer credit and payments."],
            ["🚚", "Supplier Management", "Organize supplier details and purchases."],
            ["🌐", "Multilingual Support", "Use your preferred language."],
            ["📈", "Business Reports", "Understand your sales and shop performance."]
          ].map(([icon, title, desc]) => (
            <div className="feature-card" key={title}>
              <span>{icon}</span>
              <div><h3>{title}</h3><p>{desc}</p></div>
            </div>
          ))}
        </div>

        <div className="explore-actions">
          <button className="primary-btn big-btn" onClick={() => setPage("signup")}>Get Started →</button>
          <button className="secondary-btn big-btn" onClick={() => setPage("welcome")}>Back to Home</button>
        </div>
      </div>
    );
  }

  if (!user) return null;

  // --------------------------------------------------
  // MAIN DASHBOARD
  // --------------------------------------------------

  return (
    <div className={`app-shell ${dark ? "dark" : ""}`}>
      <Sidebar />

      <main className="dashboard-main">
        <Header />
        <div className="dashboard-content">
          <Content />
        </div>
        <footer className="dashboard-footer">
          © 2026 GreenGrocer · Every Shop Deserves Intelligence 🌿
        </footer>
      </main>

      {notice && <div className="toast">✓ {notice}</div>}

      {modal && (
        <div className="modal-overlay" onClick={() => setModal("")}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setModal("")}>×</button>

            <h2>
              {modal === "product" ? "Add New Product"
                : modal === "customer" ? "Add Customer"
                : "Add Supplier"}
            </h2>

            <p>Enter the details below.</p>

            <form onSubmit={
              modal === "product" ? addProduct
                : modal === "customer" ? saveCustomer
                : saveSupplier
            }>
              {modal === "product" ? (
                <>
                  {field("name", "Product Name")}
                  {field("category", "Category")}
                  {field("price", "Price (₹)", "number")}
                  {field("stock", "Stock Quantity", "number")}
                  {field("unit", "Unit (kg, packet, litre)", "text", false)}
                  {field("minStock", "Low stock limit", "number", false)}
                </>
              ) : modal === "customer" ? (
                <>
                  {field("name", "Customer Name")}
                  {field("phone", "Mobile Number")}
                  {field("credit", "Credit Amount (₹)", "number", false)}
                </>
              ) : (
                <>
                  {field("name", "Supplier Name")}
                  {field("company", "Company Name", "text", false)}
                  {field("phone", "Mobile Number")}
                </>
              )}

              <button className="primary-btn submit-btn">
                Save Details →
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);