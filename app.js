require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const path = require('path');
const User = require('./models/User');
const Post = require('./models/Post');
const app = express();

//MongoDb connection
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("MongoDb Connected"))
    .catch((err) => console.log(err));

app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

//View Engine
app.set('view engine', 'ejs'); 
app.set('views', path.join(__dirname, 'views'));
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false
}));

app.use((req, res, next) => {
    res.locals.user = req.session.user;
    next();
});

//Static Files
app.use(express.static(path.join(__dirname, "public")));

app.get('/', async(req, res) => {
    const posts = await Post.find()
        .populate('author')
        .populate("comments.user")
        .sort({ createdAt: -1 })

    res.render('home', {posts});
});

app.get('/login', (req, res) =>{
    res.render("login");
})

app.post("/login", async (req, res) =>{
    let {email, password} = req.body;
    let user = await User.findOne({email});
    if(!user){
        return res.status(400).send("User Not Found");
    }
    if(!user || user.password !== password){
        return res.status(400).send("Incorrect Password");
    }
    req.session.user = user;
    res.redirect("/");
})

app.get('/profile', async (req, res) => {
    if(!req.session.user){
        return res.redirect("/login");
    }
    const user = await User.findById(req.session.user._id);
    const posts = await Post.find({author: user._id})
        .sort({createdAt: -1});
    res.render("profile", {
        user,
        posts,
        isFollowing: false,
        isOwnProfile: true
    });
})

app.get("/register", (req, res)=>{
    res.render("register");
})

app.post("/register", async (req, res)=>{
    let {name, email, password} = req.body;

    let user = new User({
        name,
        email,
        password
    });
    await user.save();
    res.render("login");
})

app.get("/logout", (req, res) => {

    req.session.destroy((err) => {
        if (err) {
            return res.send("Logout failed");
        }
        res.redirect("/login");
    });
});

app.get("/create-post", (req, res) => {
    if(!req.session.user){
        return res.redirect("/login");
    }
    res.render("createPost");
});

app.post("/create-post", async (req, res) => {
    if(!req.session.user){
        return res.redirect("/login");
    }
    let {content, image} = req.body;
    let post = new Post({
        content,
        image,
        author: req.session.user._id
    });
    await post.save();
    res.redirect("/");
});

app.get("/users", async (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }
    const users = await User.find({
        _id: { $ne: req.session.user._id }
    });
    res.render("users", { users });
});

app.post("/posts/:id/like", async (req, res)=>{
    if(!req.session.user){
        return res.redirect("/login");
    }
    let post = await Post.findById(req.params.id);
    const userId = req.session.user._id;
    const alreadyLiked = post.likes.includes(userId);

    if(alreadyLiked){
        post.likes.pull(userId);
    }else{
        post.likes.push(userId);
    }

    await post.save();
    res.redirect("/");
})

app.post("/posts/:id/comment", async (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    const post = await Post.findById(req.params.id);
    post.comments.push({
        user: req.session.user._id,
        text: req.body.text
    });
    await post.save();
    res.redirect("/");
});

app.post("/follow/:id", async (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    const currentUser = await User.findById(req.session.user._id);
    const targetUser = await User.findById(req.params.id);

    if (!targetUser) {
        return res.redirect("/");
    }

    // Khud ko follow nahi kar sakta
    if (currentUser._id.equals(targetUser._id)) {
        return res.redirect("/profile");
    }

    // Already following hai
    if (currentUser.following.includes(targetUser._id)) {
        currentUser.following.pull(targetUser._id);
        targetUser.followers.pull(currentUser._id);
    } 
    else {
        currentUser.following.push(targetUser._id);
        targetUser.followers.push(currentUser._id);
    }

    await currentUser.save();
    await targetUser.save();

    res.redirect("/profile/" + targetUser._id);
});

app.get("/profile/:id", async (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    const user = await User.findById(req.params.id);

    if (!user) {
        return res.redirect("/");
    }

    const posts = await Post.find({
        author: user._id
    }).sort({ createdAt: -1 });

    const currentUser = await User.findById(req.session.user._id);

    const isFollowing = currentUser.following.includes(user._id);

    res.render("profile", {
        user,
        posts,
        isFollowing,
        isOwnProfile: currentUser._id.equals(user._id)
    });

});

// Followers
app.get("/profile/:id/followers", async (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }
    const user = await User.findById(req.params.id)
        .populate("followers");

    if (!user) {
        return res.redirect("/");
    }
    res.render("followers", {
        user,
        followers: user.followers
    });
});


// Following
app.get("/profile/:id/following", async (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }
    const user = await User.findById(req.params.id)
        .populate("following");
    if (!user) {
        return res.redirect("/");
    }
    res.render("following", {
        user,
        following: user.following
    });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server started on port ${PORT}`);
});