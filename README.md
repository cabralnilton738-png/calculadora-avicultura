# 🐔 Calculadora para Projetos de Avicultura

> Ferramenta de simulação e planejamento para projetos avícolas — calcule, projete e tome decisões com dados precisos.

![Versão](https://img.shields.io/badge/vers%C3%A3o-0.0.1-blue)
![Node](https://img.shields.io/badge/Node.js-%3E%3D18-green)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue)
![React](https://img.shields.io/badge/React-19-61DAFB)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)

---

## 📋 Sobre o Projeto

A **Calculadora para Projetos de Avicultura** é uma aplicação web moderna que auxilia produtores e técnicos no **planejamento e simulação de projetos avícolas**. Por meio de um motor de simulação robusto, é possível:

- 🥚 Simular produção de ovos ao longo do ciclo produtivo
- 📊 Visualizar curvas de produção com gráficos interativos
- 📁 Exportar relatórios completos em **PDF** e **Excel**
- ⚙️ Configurar parâmetros técnicos e financeiros do lote
- 🧠 Integração com **Gemini AI** para insights inteligentes

---

## 🛠️ Tecnologias Utilizadas

| Camada | Tecnologia |
|--------|-----------|
| **Frontend** | React 19, TypeScript, Tailwind CSS v4 |
| **Build** | Vite 6 |
| **Backend** | Express.js, Node.js |
| **Banco de Dados** | SQLite (better-sqlite3) |
| **Gráficos** | Recharts |
| **Exportação** | jsPDF, XLSX |
| **IA** | Google Gemini AI (`@google/genai`) |
| **Logging** | Winston, Morgan |

---

## 🚀 Como Rodar Localmente

### Pré-requisitos

- [Node.js](https://nodejs.org/) versão **18 ou superior**
- Uma chave de API do [Google Gemini](https://aistudio.google.com/app/apikey)

### Passos

```bash
# 1. Clone o repositório
git clone https://github.com/seu-usuario/calculadora-avicultura.git
cd calculadora-avicultura

# 2. Instale as dependências
npm install

# 3. Configure as variáveis de ambiente
cp .env.example .env.local
# Edite o arquivo .env.local e adicione sua GEMINI_API_KEY

# 4. Inicie o servidor de desenvolvimento
npm run dev
```

A aplicação estará disponível em: **http://localhost:3000**

---

## ⚙️ Variáveis de Ambiente

Copie o arquivo `.env.example` para `.env.local` e preencha os valores:

| Variável | Descrição | Obrigatório |
|----------|-----------|-------------|
| `GEMINI_API_KEY` | Chave da API do Google Gemini | ✅ Sim |
| `APP_URL` | URL base da aplicação | Opcional |

---

## 📦 Scripts Disponíveis

```bash
npm run dev      # Inicia o servidor de desenvolvimento (porta 3000)
npm run build    # Gera o build de produção na pasta /dist
npm run preview  # Pré-visualiza o build de produção
npm run lint     # Verifica erros de TypeScript
npm run clean    # Remove a pasta /dist
```

---

## 📁 Estrutura do Projeto

```
calculadora-avicultura/
├── src/
│   ├── App.tsx              # Componente principal da aplicação
│   ├── main.tsx             # Ponto de entrada React
│   ├── index.css            # Estilos globais
│   ├── types.ts             # Tipos TypeScript
│   ├── simulationEngine.ts  # Motor de simulação avícola
│   └── components/          # Componentes reutilizáveis
├── server.ts                # Servidor Express com Vite middleware
├── index.html               # Template HTML
├── vite.config.ts           # Configuração do Vite
├── tsconfig.json            # Configuração do TypeScript
├── package.json             # Dependências e scripts
├── .env.example             # Modelo de variáveis de ambiente
└── .gitignore               # Arquivos ignorados pelo Git
```

---

## 🤝 Contribuindo

Contribuições são bem-vindas! Siga os passos abaixo:

1. Faça um **fork** do repositório
2. Crie uma branch para sua feature: `git checkout -b feature/minha-feature`
3. Faça commit das suas alterações: `git commit -m 'feat: adiciona minha feature'`
4. Faça push para a branch: `git push origin feature/minha-feature`
5. Abra um **Pull Request**

---

## 📄 Licença

Este projeto está sob a licença **MIT**. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.

---

<div align="center">
  Desenvolvido com ❤️ para o setor avícola brasileiro 🇧🇷
</div>
