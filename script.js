//  Firebase Configuration
 
const firebaseConfig = {
  apiKey: "AIzaSyAbOE-QEGDrVW3gGFF7gICwGn3geO-nZmI",
  authDomain: "expense-tracker-78925.firebaseapp.com",
  projectId: "expense-tracker-78925",
  storageBucket: "expense-tracker-78925.firebasestorage.app",
  messagingSenderId: "212646844838",
  appId: "1:212646844838:web:807dbc8cb5eb750f3f1767",
  
};


//  Initialize Firebase
firebase.initializeApp(firebaseConfig);

//  Anonymous Authentication 
firebase.auth().signInAnonymously()
  .then(() => {
    console.log("✅ Logged in anonymously");
  })
  .catch((error) => {
    console.error("❌ Auth error:", error);
  });

//  Firestore reference
var db = firebase.firestore();


let expenseChart = null;

let currentExpenses = [];

//  Function: Format Currency based on selected typec
let currentCurrency = localStorage.getItem("currency") || "INR";

const currencySymbols = {
  INR: "₹",
  USD: "$"
};

//  Format Currency Function
function formatCurrency(amount) {
  const value = Math.abs(amount);

  if (currentCurrency === "INR") {
    return (amount < 0 ? "-" : "") + currencySymbols.INR + value.toLocaleString("en-IN");
  } else {
    return (amount < 0 ? "-" : "") + currencySymbols.USD + value.toLocaleString("en-US" );
  }
}

//  Function: Get Start and End Dates for This Month / Last Month
function getMonthRange(type) {
  const now = new Date();
  let start, end;

  if (type === "this") {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  } else {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    end = new Date(now.getFullYear(), now.getMonth(), 0);
  }

  return {
    start: start.toISOString().split("T")[0],
    end: end.toISOString().split("T")[0]
  };
}





//  User specific expenses reference
function getUserExpensesRef() {
  const user = firebase.auth().currentUser;
  return db
    .collection("users")
    .doc(user.uid)
    .collection("expenses");
}
const budgetInput = document.getElementById("budget-input");
const saveBudgetBtn = document.getElementById("save-budget-btn");
const budgetWarning = document.getElementById("budget-warning");
const monthSelect = document.getElementById('monthpicker');


const today = new Date();
monthSelect.value = today.toISOString().slice(0, 7);

let monthlyBudget = localStorage.getItem("monthlyBudget");

if (monthlyBudget) {
  budgetInput.value = monthlyBudget;
}

// Global variables for DOM elements and Chart instance
const expenseForm = document.getElementById('expense-form');
const transactionList = document.getElementById('transaction-list');
const voiceInputBtn = document.getElementById('voice-input-btn');
const loadingSpinner = document.getElementById('loading-spinner');
const chartCanvas = document.getElementById('expense-chart').getContext('2d');

// Summary Elements
const netBalanceElement = document.getElementById('net-balance');
const totalIncomeElement = document.getElementById('total-income');
const totalExpenseElement = document.getElementById('total-expense');

// --- 1. Real-time Auto-Updation (Firebase onSnapshot) ---
// This function runs every time data changes in Firestore

function setupRealtimeListener(selectedMonth) {
  loadingSpinner.style.display = 'block';

  let query = getUserExpensesRef().orderBy("date", "desc");

  //  Month filter logic
if (selectedMonth) {
  const year = Number(selectedMonth.split("-")[0]);
const month = Number(selectedMonth.split("-")[1]) - 1;

const startDate = new Date(year, month, 1).toISOString().split("T")[0];
const endDate = new Date(year, month + 1, 0).toISOString().split("T")[0];

}
  query.onSnapshot((snapshot) => {
    currentExpenses = [];
    let expenses = [];
    let totalIncome = 0;
    let totalExpense = 0;
    let categoryTotals = {};

    snapshot.forEach(doc => {
      const data = doc.data();
      const amount = parseFloat(data.amount);

if (amount <= 0) {
  alert("❌ Amount must be greater than 0");
  return;
}
      const expenseObj = { id: doc.id, ...data };
expenses.push(expenseObj);
currentExpenses.push(expenseObj);

      if (data.type === 'income') {
        totalIncome += amount;
      } else {
        totalExpense += amount;
        categoryTotals[data.category] =
          (categoryTotals[data.category] || 0) + amount;
      }
    });

    const netBalance = totalIncome - totalExpense;

// Update UI Elements
    renderTransactionList(expenses);
    updateSummary(totalIncome, totalExpense, netBalance);
    renderChart(categoryTotals);

    loadingSpinner.style.display = 'none';
  });

  predictMonthlyExpense();
}

        
// 💡 Function: Update Net Balance, Income, and Expense Display
function updateSummary(income, expense, net) {
  totalIncomeElement.textContent = formatCurrency(income);
  totalExpenseElement.textContent = formatCurrency(expense);
  netBalanceElement.textContent = formatCurrency(net);

  netBalanceElement.style.color = net < 0 ? 'red' : 'green';

  if (monthlyBudget && expense > monthlyBudget) {
    budgetWarning.style.display = "block";
  } else {
    budgetWarning.style.display = "none";
  }
}


// 💡 Function: Render Transaction List (with Delete Button)
function renderTransactionList(expenses) {
    transactionList.innerHTML = '';
    expenses.forEach(expense => {
        const listItem = document.createElement('li');
        // Date formatting: Ensure date is correctly parsed
        const dateObj = new Date(expense.date + 'T00:00:00'); 
        const dateStr = dateObj.toLocaleDateString();
        
        const amountClass = expense.type === 'income' ? 'income-amount' : 'expense-amount';
        

        listItem.innerHTML = `
            <div>
                <span>${expense.description} (${expense.category}) - ${dateStr}</span>
            </div>
            <div class="transaction-actions">
                <span class="amount ${expense.type}">
                ${formatCurrency
                  (expense.type === 'expense'
                     ? -expense.amount
                      : expense.amount)}
                      </span>
                <button 
                    class="delete-btn" 
                    data-id="${expense.id}" 
                    onclick="deleteTransaction('${expense.id}')"
                >🗑</button> 
            </div>
        `;
        transactionList.appendChild(listItem);
    });
}


// --- 2. Adding Expense/Income to Firebase ---
expenseForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const amount = document.getElementById('amount').value;
    const description = document.getElementById('description').value;
    const category = document.getElementById('category').value;
    const date = document.getElementById('date').value;
    
    // Get the Type (income or expense)
    const type = document.querySelector('input[name="type"]:checked').value; 

    if (!amount || !description || !category || !date) {
        alert('Please fill out all fields.');
        return;
    }

    try {
        await getUserExpensesRef().add({
            amount: amount, 
            description,
            category,
            date,
            type, // Saving the type
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        expenseForm.reset(); 
        document.getElementById('type-expense').checked = true; 

    } catch (error) {
        console.error("Error adding document: ", error);
        alert("adding transaction failed. Please check console for details.");
    }
});


// --- 3. Chart Graphs (only for expenses) ---
function renderChart(categoryTotals) {
    if (expenseChart) {
        expenseChart.destroy(); 
    }
    
    const labels = Object.keys(categoryTotals);
    const dataValues = Object.values(categoryTotals);
    
    if (dataValues.length === 0) {
        // Stop if no expense data to display
        return; 
    }

    const colors = ['#007bff', '#28a745', '#ffc107', '#dc3545', '#6f42c1', '#17a2b8'];

    expenseChart = new Chart(chartCanvas, {
        type: 'doughnut', 
        data: {
            labels: labels,
            datasets: [{
                data: dataValues,
                backgroundColor: labels.map((_, i) => colors[i % colors.length]),
                hoverOffset: 10 
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    position: 'right',
                },
                title: {
                    display: false,
                }
            }
        }
    });
}


// --- 4. Voice Input (Web Speech API) ---
voiceInputBtn.addEventListener('click', () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert("Voice Input feature is not supported in your browser.");
        return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US'; 
    recognition.interimResults = false;
    
    voiceInputBtn.textContent = '... Listening ...';
    voiceInputBtn.disabled = true;

    recognition.start();

    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        const amountMatch = transcript.match(/(\d+(\.\d{1,2})?)/); 
        let amount = amountMatch ? parseFloat(amountMatch[0]) : '';
        
        let type = 'expense';
        let category = 'Other';
        const lowerTranscript = transcript.toLowerCase();

        // Determine Type (Income/Expense)
        if (lowerTranscript.includes('salary') || lowerTranscript.includes('income')) {
            type = 'income';
            document.getElementById('type-income').checked = true;
            category = 'Salary';
        } else {
            document.getElementById('type-expense').checked = true;
            if (lowerTranscript.includes('food') || lowerTranscript.includes('coffee')) {
                category = 'Food';
            } else if (lowerTranscript.includes('bill') || lowerTranscript.includes('rent')) {
                category = 'Bills';
            }
        }
        
        document.getElementById('amount').value = amount;
        document.getElementById('description').value = transcript; 
        document.getElementById('category').value = category; 
        
        voiceInputBtn.textContent = '🎤 Voice Input';
        voiceInputBtn.disabled = false;
    };

    recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        voiceInputBtn.textContent = '🎤 Voice Input';
        voiceInputBtn.disabled = false;
    };

    recognition.onend = () => {
        if (voiceInputBtn.disabled) {
            voiceInputBtn.textContent = '🎤 Voice Input';
            voiceInputBtn.disabled = false;
        }
    }
});


// --- 5. New Function: Delete Transaction ---
// This function needs to be global because it is called from the HTML button's onclick
async function deleteTransaction(id) {
    if (confirm('Are you sure you want to delete this transaction?')) {
        try {
            // Use the document ID to delete the entry from Firestore
            await getUserExpensesRef().doc(id).delete();
            console.log("Transaction successfully deleted!");
        } catch (error) {
            console.error("Error removing document: ", error);
            alert("Deletion failed! Please check console for details.");
        }
    }
}


firebase.auth().onAuthStateChanged((user) => {
  if (user) {
    console.log(" Auth ready, UID:", user.uid);
    setupRealtimeListener(monthSelect.value); 
  }
});


// --- 6. New Feature: Filter by This Month / Last Month ---
document.getElementById("this-month-btn").addEventListener("click", () => {
  const range = getMonthRange("this");
  setupRealtimeListener(range.start, range.end);
});

document.getElementById("last-month-btn").addEventListener("click", () => {
  const range = getMonthRange("last");
  setupRealtimeListener(range.start, range.end);
});


const darkToggle = document.getElementById("dark-mode-toggle");

// Load saved mode
if (localStorage.getItem("darkMode") === "on") {
  document.body.classList.add("dark");
  darkToggle.textContent = "☀ Light Mode";
}

darkToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");

  if (document.body.classList.contains("dark")) {
    localStorage.setItem("darkMode", "on");
    darkToggle.textContent = "☀ Light Mode";
  } else {
    localStorage.setItem("darkMode", "off");
    darkToggle.textContent = "🌙 Dark Mode";
  }
});

// --- 6:-Set Monthly Budget ---

saveBudgetBtn.addEventListener("click", () => {
  const value = parseFloat(budgetInput.value);

  if (!value || value <= 0) {
    alert("Please enter valid budget amount");
    return;
  }

  localStorage.setItem("monthlyBudget", value);
  monthlyBudget = value;
  alert("✅ Budget saved");
});

document.getElementById("export-btn").addEventListener("click", () => {
  if (currentExpenses.length === 0) {
    alert("No data to export");
    return;
  }

  let csv = "Date,Type,Category,Description,Amount\n";

  currentExpenses.forEach(e => {
    csv += `${e.date},${e.type},${e.category},"${e.description}",${e.amount}\n`;
  });

  const blob = new Blob([csv], { type: "text/csv" });
  const url = window.URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "expenses.csv";
  a.click();

  window.URL.revokeObjectURL(url);
});


function predictMonthlyExpense() {
  if (currentExpenses.length < 3) {
    document.getElementById("prediction-text").textContent =
      "Add more data for prediction";
    return;
  }

  let total = 0;
  let daysSet = new Set();

  currentExpenses.forEach(e => {
    if (e.type === "expense") {
      total += Number(e.amount);
      daysSet.add(e.date);
    }
  });

  const activeDays = daysSet.size;
  if (activeDays === 0) return;

  const dailyAvg = total / activeDays;

  const today = new Date();
  const daysInMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0
  ).getDate();

  const predicted = Math.round(dailyAvg * daysInMonth);

  let msg = `📊 Estimated monthly expense: ${formatCurrency(predicted)}`;

  if (predicted > budget) {
    msg += " ⚠ Budget likely to exceed!";
  } else {
    msg += " ✅ Within budget";
  }

  document.getElementById("prediction-text").textContent = msg;
}

monthSelect.addEventListener('change', () => {
  setupRealtimeListener(monthSelect.value);
});


const currencySelect = document.getElementById("currency-select");

currencySelect.value = currentCurrency;

currencySelect.addEventListener("change", () => {
  currentCurrency = currencySelect.value;
  localStorage.setItem("currency", currentCurrency);

  setupRealtimeListener(monthSelect.value);
});