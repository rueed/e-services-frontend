import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from "@tailwindcss/vite" 
// https://vite.dev/config/
const configuration = {
  plugins: [react(), tailwindcss()]
}

export default defineConfig(configuration)


//- React plugin: Helps Vite work with React efficiently.