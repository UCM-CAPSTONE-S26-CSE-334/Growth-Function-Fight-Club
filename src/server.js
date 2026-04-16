import dotenv from 'dotenv'
dotenv.config()

// Separated the Logic from the server listening so that jest can test those endpoints
const { default: app } = await import('./app.js') //uses await so that dotenv.config can run before this line

const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`Server started on port: ${PORT}`)
})