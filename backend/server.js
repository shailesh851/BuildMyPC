


const axios = require("axios");
const exp = require("express");
const cookieParser = require("cookie-parser");
const crypto = require("crypto");
const app = exp();
const cors = require("cors");
app.use(exp.json());
const nodemailer = require("nodemailer");

app.use(cookieParser());

const dotenv =require("dotenv");
dotenv.config();

const allowedOrigins = [
  "http://localhost:3000",
  "https://bbuildmypc.onrender.com",   // local React
  "https://fbuildmypc.onrender.com"  // live deployed React
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);


const PORT = process.env.PORT || 4000;
const Product = require("./useModels/Product.js"); // Your Mongoose model
const selectedProducts = require("./useModels/selectedProducts.js"); // Your Mongoose model
const CartProduct = require("./useModels/ShoppingCart.js"); // Your Mongoose model
const SignUp = require("./useModels/SignUp.js"); // Your Mongoose model
const Login = require("./useModels/Login.js"); // Your Mongoose model
const LoginUserProducts = require("./useModels/LoginUserProducts.js"); // Your Mongoose model

app.get("/products", async (req, res) => {
  console.log(req.cookies.UserEmail)
  const data = await Product.find(); // Fetch all documents from MongoDB
  res.json(data);                  // Send JSON response
});

app.post("/productSelected", async (req, res) => {

  try {
    
    const {type} = req.body;
  
    // Update existing document with same type OR insert a new one
    const updatedProduct = await LoginUserProducts.findOneAndUpdate(
      { type: type }, // ✅ find by type and user email
      {
        Email:req.cookies.UserEmail,
        ProductsPlace:"SelectedProducts",
        title:req.body.title,
        image_url:req.body.image_url,
        brand:req.body.brand,
        type:req.body.type,
        original_price:req.body.original_price,
        discounted_price:req.body.discounted_price
      },
      {
        new: true,    // return updated doc
        upsert: true, // create new if not found
      }
    );

    res.status(201).json({
      message: "✅ Product saved/updated successfully",
      product: updatedProduct
    });
  } catch (error) {
    res.status(500).json({
      error: "❌ Failed to save product",
      details: error.message
    });
  }
});


app.get("/getSelectedproducts", async (req, res) => {
  const selectData = await LoginUserProducts.find(); // Fetch all documents from MongoDB
  res.json({data:selectData,user:req.cookies.UserEmail,loc:"SelectedProducts"});                  // Send JSON response
});

app.delete("/removeSelectedItem", async (req, res) => {
  try {
    const { type } = req.body;

    if (!type) {
      return res.status(400).json({ error: "Type is required" });
    }

    const result = await LoginUserProducts.deleteOne({ type: req.body.type,Email:req.cookies.UserEmail  });
    if (result.deletedCount > 0) {
      res.json({ message: "Product deleted successfully" });
    } else {
      res.status(404).json({ message: "No product found with this type" });
    }
  } catch (error) {
    console.error("Error deleting product:", error);
    res.status(500).json({ error: "Failed to delete product" });
  }
});

app.post("/addToCart", async (req, res) => {
  try {
    const email = req.cookies.UserEmail;
    if (!email) {
      return res.status(400).json({ error: "User not logged in" });
    }

    if (req.body.status_msg === "ADD") {
      // Fetch user's selected products
      const docsToInsert = await LoginUserProducts.find({ Email: email, ProductsPlace: "SelectedProducts" });

      if (docsToInsert.length === 0) {
        return res.status(404).json({ message: "No selected products found" });
      }

      // Prepare new documents for CartProducts
      const cartDocs = docsToInsert.map(doc => {
        const obj = doc.toObject();
        delete obj._id;           // remove original _id to avoid duplicates
        obj.ProductsPlace = "CartProducts";
        return obj;
      });

      // Insert into LoginUserProducts
      await LoginUserProducts.insertMany(cartDocs);

      return res.status(201).json({ message: "✅ Products added to cart successfully" });
    } 
    else if (req.body.status_msg === "REMOVE") {
      // Remove all SelectedProducts for this user
      await LoginUserProducts.deleteMany({ Email: email, ProductsPlace: "SelectedProducts" });
      return res.json({ message: "✅ Selected products removed" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});


app.get("/getCartproducts", async (req, res) => {
  const CartData = await LoginUserProducts.find({Email:req.cookies.UserEmail,ProductsPlace:"CartProducts"}); // Fetch all documents from MongoDB
  res.json(CartData);               // Send JSON response
});

// In Express.js
app.delete("/removeCart", async (req, res) => {
  try {
    const { _id } = req.body;   // axios will send {data: {_id: "value"}}
    if (!_id) {
      return res.status(400).json({ error: "Product ID required" });
    }
    const result = await LoginUserProducts.deleteOne({ _id: _id });

    if (result.deletedCount > 0) {
      res.status(200).json({ message: "Product removed successfully" });
    } else {
      res.status(404).json({ message: "Product not found" });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/addCart", async (req, res) => {
  try {
    const updatedProduct = await LoginUserProducts.insertMany(
      {
        Email:req.cookies.UserEmail,
        ProductsPlace:"CartProducts",
        title:req.body.title,
        image_url:req.body.image_url,
        brand:req.body.brand,
        type:req.body.type,
        original_price:req.body.original_price,
        discounted_price:req.body.discounted_price
      }
      
    );
    res.status(201).json({ message: "Product added to cart", data: cartProduct });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

 // keep in env variable
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
app.post("/chat", async (req, res) => {
  const { conversation } = req.body; // an array of messages

  if (!conversation || !conversation.length) {
    return res.status(400).json({ error: "Conversation is required" });
  }

  try {
    // Convert conversation into Gemini format
    const contents = conversation.map(msg => ({
      role: msg.sender === "user" ? "user" : "assistant",
      parts: [{ text: msg.text }]
    }));

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      { contents },
      { headers: { "Content-Type": "application/json" } }
    );
  
    const reply =
      response.data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "⚠️ No response from Gemini";

    res.json({ reply });
  } catch (error) {
    console.error("Gemini API error:", error.response?.data || error.message);
    res.status(500).json({ error: error.response?.data || error.message });
  }
});
app.get("/get-csrf", (req, res) => {
  const csrfToken = require("crypto").randomBytes(24).toString("hex");


res.cookie("csrftoken", csrfToken, {
  httpOnly: true,  
  secure: true,    
  sameSite: "None" 
});


  res.json({ csrfToken });
});

app.post("/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    

      if (!name || !email || !password) {
      return res.status(400).json({ message: "Please fill all details" });
      }

      // Check if user already exists
      const existingUser = await SignUp.findOne({ Email: email });
      if (existingUser) {
        return res.status(400).json({ message: "User already registered" });
      }

      // Insert new user
      const newUser = new SignUp({
        UserName: name,
        Email: email,
        Password: password,
      });

      await newUser.save();
      res.cookie("UserEmail", email, {httpOnly: true,secure: true,sameSite: "None",maxAge: 7 * 24 * 60 * 60 * 1000, path: "/"});
      res.cookie("UserName", name, {httpOnly: true,secure: true,sameSite: "None",maxAge: 7 * 24 * 60 * 60 * 1000, path: "/"});
      return res.status(201).json({ message: "Signup successful", user: newUser });
        
    

    
  } catch (error) {
    console.error("❌ Error in signup:", error);
    return res.status(500).json({ message: "Server error" });
  }
});

// Login
app.post("/login", async (req, res) => {
  try {
    const {email, password } = req.body;


    if (!email || !password) {
      return res.status(400).json({ message: "Please fill all details" });
    }

    // Check user exists
    const user = await SignUp.findOne({ Email: email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }
    else{

      if (user.Password !== password) {
        return res.status(400).json({ message: "Invalid credentials" });
      }
      else{
          const user1 = await SignUp.findOne({ Email: req.body.email });
          res.cookie("UserEmail", email, {
          httpOnly: true,
          secure: true,
          sameSite: "None",
          maxAge: 7 * 24 * 60 * 60 * 1000,
          path: "/"
        });
        res.cookie("UserName", user1.UserName, {
          httpOnly: true,
          secure: true,
          sameSite: "None",
          maxAge: 7 * 24 * 60 * 60 * 1000,
          path: "/"
        });

        return res.status(200).json({ message: "Login successful", user });



      }

      
    }

    // Check password
    

    // Optional: log login history if needed
    //const NewUserLogin = new Login({ UserName: user.UserName, Email: user.Email,Password:user.Password });
    //await NewUserLogin.save();
  

    
  } catch (error) {
    console.error("❌ Error in login:", error);
    return res.status(500).json({ message: "Server error" });
  }
});

app.get("/logincheck", async (req, res) => {
  try {
    // ✅ Find the currently logged in user
    //const loggedUser = await Login.findOne(); // You can also use session/email from req if available
    const user = await SignUp.findOne({ Email: req.cookies.UserEmail });

    if (req.cookies.UserName) {
      if(!user.City || !user.State ||!user.Pincode||!user.Phone){
        return res.json({login:"notexist", status: false });
      }
      else{
        return res.json({login:"exist",status:true})
      }
      
    }
    else{
      return res.json({status: false, redirect: "/signup" });
    }


  
  } catch (error) {
    console.error("Error in /logincheck:", error);
    return res.status(500).json({ status: false, message: "Server error" });
  }
});


app.get("/logincheckProfile", async (req, res) => {
  
    
    const loggedUser = req.cookies.UserEmail
    if (loggedUser) {
      return res.json({login:"exist"});
    }
  

});



// address route
app.post("/addressSave", async (req, res) => {
  try {
    const { city, state, pincode, phone } = req.body;
    if (!city || !state || !pincode || !phone) {
      return res.json({message: "Fill all address filed" });
    }
    // 🔹 Find the logged-in user in Login collection
   
    


    const updatedProduct = await SignUp.findOneAndUpdate(
      { Email: req.cookies.UserEmail},        // search by type
      {
        City:city,
        State:state,
        Pincode:pincode,
        Phone:phone,
      },              // new data to replace with
      { new: true, upsert: true } // return updated doc, create if not found
    );

    return res.json({ success: true, message: "Address saved successfully!" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/fatchProfileDetails", async (req, res) => {
  try {

    const email = req.cookies.UserEmail // latest logged in user
    if (!email) {
      return res.status(400).json({ message: "No user logged in" });
    }

    const userDetails = await SignUp.findOne({ Email: email });
    if (!userDetails) {
      return res.status(404).json({ message: "User details not found" });
    }

    res.status(200).json(userDetails);
  } catch (err) {
    console.error("❌ Error in fetching profile details:", err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/logout", async (req, res) => {
  try {


    res.clearCookie("UserName",{ path: "/", sameSite: "None", secure: true })
    res.clearCookie("UserEmail",{ path: "/", sameSite: "None", secure: true })
    res.status(200).json({ message: "Logout successful" });
  } catch (err) {
    console.error("❌ Error in logout:", err);
    res.status(500).json({ message: "Server error during logout" });
  }
});

app.post("/profileImage",async(req,res)=>{
  const {url}=req.body
  const email=req.cookies.UserEmail
  const updatedProduct = await SignUp.findOneAndUpdate(
      { Email: email },        // search by type
      {
        ImageURL:url
      },              // new data to replace with
      { new: true, upsert: true } // return updated doc, create if not found
    );
    return res.json({ success: true, message: "Address saved successfully!" });

})

  

app.get("/prepareHistory", async (req, res) => {
  try {
    // 1. Find the logged-in user
    const email = req.cookies.UserEmail
    if (!email) {
      return res.status(404).json({ error: "No logged in user found" });
    }


    // 2. Get this user's saved products from LoginUserProducts
    const userProducts = await LoginUserProducts.find({ Email: email });

    // 3. Separate products
    const selectedToInsert = [];
    const cartToInsert = [];

    userProducts.forEach((item) => {
      const obj = item.toObject();
      delete obj._id;   // avoid duplicate key error
      delete obj.Email; // not needed in original collection
      delete obj.ProductsPlace;

      if (item.ProductsPlace === "SelectedProducts") {
        selectedToInsert.push(obj);
      } else if (item.ProductsPlace === "CartProducts") {
        cartToInsert.push(obj);
      }
    });

    // 4. Clear old collections (optional: if you want to replace)
    await selectedProducts.deleteMany({});
    await CartProduct.deleteMany({});

    // 5. Insert new ones
    if (selectedToInsert.length > 0) {
      await selectedProducts.insertMany(selectedToInsert);
    }
    if (cartToInsert.length > 0) {
      await CartProduct.insertMany(cartToInsert);
    }

    return res.json({
      message: "✅ History restored successfully",
      selectedCount: selectedToInsert.length,
      cartCount: cartToInsert.length,
    });

  } catch (error) {
    console.error("Error in /prepareHistory:", error);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/forgotdetails",async(req,res)=>{
  const {user}=req.body

  const userexist = await SignUp.findOne({ Email: user });
  if(userexist){

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: "kushwahshailesh12@gmail.com",  // your Gmail
        pass: "ayyf hxka eatb ipcy"        // 16-character App Password
      }
    });
    const otpinfloat= Math.random()*1000000
    const otp=Math.floor(otpinfloat)


    const mailOptions = {
      from: "kushwahshailesh12@gmail.com",
      to: user,
      subject: "PC Build",
      text: "Thank you !",
      html: "<h3 >Your six digit otp is <h1>"+otp+"</h1> Do not share it with anyone.</h3>"
    };

    transporter.sendMail(mailOptions, (err, info) => {
      if (err) {
        console.error("Error:", err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
    console.log(otp)
    return res.json({"otp":otp});

  }
  else{
    return res.status(500).json({ error: "Sign Up required !" });
  }
})
app.post("/passwordchange",async(req,res)=>{
  const {otp,newPassword,user}=req.body
  const userexist = await SignUp.findOne({ Email: user });
  if(userexist){
        const updatedProduct = await SignUp.findOneAndUpdate(
      { Email: user},        // search by type
      {
        Password:newPassword
      }
    );

    return res.json({message:"password changed successfully!"})
  }
  else{
    return res.json({message:"password change failed "})
  }

})

app.listen(PORT, () => {
  console.log(`✅ Server is running on port ${PORT}`);
});
