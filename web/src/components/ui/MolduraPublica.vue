<script setup lang="ts">
import logoIPB2 from "../../assets/LOGOIPB2.png";

// Revisão de usabilidade (13/12/2026), R2-PB6 e R2-PB10: a moldura das telas públicas
// (Login, Primeiro acesso, Cadastro inicial e Termo), antes copiada em três arquivos e
// diferente no Termo. Marca à esquerda (a arte da igreja e o slogan não mudam), cartão à
// direita com a largura pedida e o rodapé "KoinoniaHub © 2026". No celular a marca fica
// compacta, para o formulário começar perto do topo (antes começava perto de y = 315).
withDefaults(defineProps<{ largura?: number }>(), { largura: 400 });
</script>

<template>
  <div class="login-container">
    <div class="login-marca">
      <div class="login-marca-conteudo">
        <img :src="logoIPB2" alt="IPB" class="login-logo" />
        <h1 class="login-marca-titulo">KoinoniaHub</h1>
        <p class="login-marca-slogan">"Corpo vivo de Cristo vivendo em família"</p>
        <div class="login-marca-separador"></div>
        <p class="login-marca-descricao">Sistema de Gestão da Escola Bíblica Dominical</p>
      </div>
    </div>

    <div class="login-formulario-area">
      <div class="login-formulario-card" :style="{ maxWidth: `${largura}px` }">
        <slot />
        <div class="login-rodape" data-testid="moldura-rodape">KoinoniaHub © 2026</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-container {
  display: flex;
  min-height: 100vh;
}

.login-marca {
  flex: 1;
  background: linear-gradient(
    160deg,
    var(--ipb-verde-escuro, #1a3b25) 0%,
    var(--ipb-verde, #234f32) 100%
  );
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px;
  /* O formulário pode ser mais alto que a janela: a marca fica e só o formulário rola. */
  position: sticky;
  top: 0;
  align-self: flex-start;
  min-height: 100vh;
  overflow: hidden;
}

.login-marca::before {
  content: "";
  position: absolute;
  top: -30%;
  right: -20%;
  width: 500px;
  height: 500px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.03);
}

.login-marca::after {
  content: "";
  position: absolute;
  bottom: -20%;
  left: -10%;
  width: 400px;
  height: 400px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.02);
}

.login-marca-conteudo {
  text-align: center;
  color: #fff;
  position: relative;
  z-index: 1;
  max-width: 360px;
}

.login-logo {
  width: 120px;
  height: auto;
  margin-bottom: 28px;
  filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.3));
}

.login-marca-titulo {
  font-family: var(--font-display, Georgia);
  font-size: 32px;
  font-weight: 900;
  letter-spacing: 0.5px;
  margin-bottom: 12px;
}

.login-marca-slogan {
  font-family: var(--font-display, Georgia);
  font-style: italic;
  font-size: 15px;
  opacity: 0.8;
  line-height: 1.5;
}

.login-marca-separador {
  width: 60px;
  height: 2px;
  background: rgba(255, 255, 255, 0.3);
  margin: 24px auto;
}

.login-marca-descricao {
  font-size: 13px;
  opacity: 0.55;
  letter-spacing: 0.3px;
}

.login-formulario-area {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px;
  background: var(--ipb-cinza-bg, #f7f7f7);
  min-width: 0;
}

.login-formulario-card {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  background: var(--ipb-branco, #fff);
  border-radius: var(--radius-md, 10px);
  padding: 40px 36px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.06);
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
}

.login-rodape {
  margin-top: 32px;
  text-align: center;
  font-size: 12px;
  color: var(--ipb-cinza-claro, #7a7a7a);
}

/* R2-PB6: no celular a marca fica compacta (logo de 56 px, sem o separador e a descrição).
   A arte e o slogan continuam. */
@media (max-width: 768px) {
  .login-container {
    flex-direction: column;
  }

  /* Testes manuais das telas 8 a 11 (16/12/2026): a marca não cresce e o cartão fica logo
     abaixo dela. Antes as duas partes dividiam a sobra da altura da tela: com pouco conteúdo
     (link que não vale mais no primeiro acesso), a faixa verde ficava alta e o cartão solto
     no meio. */
  .login-marca {
    flex: 0 0 auto;
    padding: 20px;
    position: relative;
    align-self: auto;
    min-height: auto;
  }

  .login-logo {
    width: 56px;
    margin-bottom: 8px;
  }

  .login-marca-titulo {
    font-size: 22px;
    margin-bottom: 4px;
  }

  .login-marca-slogan {
    font-size: 13px;
  }

  .login-marca-separador,
  .login-marca-descricao {
    display: none;
  }

  .login-formulario-area {
    flex: 1 1 auto;
    align-items: flex-start;
    padding: 16px;
  }

  .login-formulario-card {
    padding: 24px 18px;
  }
}
</style>
